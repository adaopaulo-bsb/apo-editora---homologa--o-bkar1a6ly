//
// 0030_correcoes_raiox_arquivos.js — correções de dados da obra tgj7qsrl7npuyfo
// (teste E2E da Tati, 2026-12-02). Idempotente: reexecutar não apaga nem
// altera nada além do que já estiver corrigido.
//
// 1. RAIO-X DUPLICADO: mantém o registro raio_x (obra + versão v1) MAIS
//    COMPLETO (mais campos preenchidos; empate ⇒ o mais antigo) e apaga os
//    demais. Cada remoção vai para a auditoria (acao=limpeza_raiox_duplicado,
//    com ids mantido/removido).
// 2. FAIXA DE PREÇO: faixas do registro mantido em CENTAVOS. Valor entre 1 e
//    999 é tratado como reais (legado) e multiplicado por 100; faixa zerada é
//    recalculada a partir da linha VIGENTE de tabela_precos (nunca preço fixo
//    no código). Antes/depois vão para a auditoria.
// 3. ARQUIVOS: registros de arquivos da obra sem metadados (tamanho_bytes=0 ou
//    sem hash) recebem tamanho, nome, hash e enviado_em a partir do binário
//    armazenado. Só ids/contagens/valores numéricos na auditoria — nunca conteúdo.
//
migrate(
  (app) => {
    var OBRA_ID = 'tgj7qsrl7npuyfo'

    // ---------- 0. Campo executando_desde em jobs (usado pelo cron) ----------
    // Sem este campo, job.set('executando_desde') é ignorado em silêncio e o
    // filtro do cron não compila. Idempotente: só cria se não existir.
    try {
      var colJobs = app.findCollectionByNameOrId('jobs')
      if (!colJobs.fields.getByName('executando_desde')) {
        colJobs.fields.add(new DateField({ name: 'executando_desde' }))
        app.save(colJobs)
        auditoria('migracao_jobs_executando_desde', 'ok', 'campo executando_desde criado em jobs')
      }
    } catch (errCampo) {
      auditoria('migracao_jobs_executando_desde', 'erro', 'falha ao criar campo')
      console.log('APO_MIGR_0030 campo_falhou ' + String(errCampo).slice(0, 150))
    }

    function auditoria(acao, resultado, detalhe) {
      try {
        var rec = new Record(app.findCollectionByNameOrId('auditoria'))
        rec.set('acao', String(acao).slice(0, 100))
        rec.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        rec.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(rec)
      } catch (err) {
        console.log('APO_MIGR_0030 falha auditoria ' + String(err).slice(0, 150))
      }
    }

    function listar(colecao, filtro, sort) {
      try {
        return app.findRecordsByFilter(colecao, filtro, sort || '', 200, 0)
      } catch (_) {
        return []
      }
    }

    // Mesma regra de faixas usada pelo jobs_processor.js: sempre centavos.
    function paraCentavos(v) {
      var n = Number(v) || 0
      if (n > 0 && n < 1000) return Math.round(n * 100)
      return Math.round(n)
    }

    function linhaVigente(codigo) {
      var hoje = new Date().toISOString().slice(0, 10)
      var filtro =
        "servico_codigo = '" +
        codigo +
        "' && ativo = true && vigente_de <= '" +
        hoje +
        " 00:00:00.000Z' && (vigente_ate = '' || vigente_ate >= '" +
        hoje +
        " 00:00:00.000Z')"
      var linhas = listar('tabela_precos', filtro, '-vigente_de')
      return linhas.length > 0 ? linhas[0] : null
    }

    // Pontuação de completude de um raio_x: quantos campos úteis estão preenchidos.
    function completude(rx) {
      var p = 0
      if (Number(rx.get('nota_prontidao')) > 0) p++
      if (String(rx.getString('faixa_prontidao') || '') !== '') p++
      if (Number(rx.get('faixa_preco_min')) > 0) p++
      if (Number(rx.get('faixa_preco_max')) > 0) p++
      if (Number(rx.get('faixa_prazo_min_dias')) > 0) p++
      if (Number(rx.get('faixa_prazo_max_dias')) > 0) p++
      if (String(rx.getString('modelo') || '') !== '') p++
      if (Number(rx.get('tokens_in')) > 0) p++
      if (Number(rx.get('tokens_out')) > 0) p++
      if (Number(rx.get('caracteres_analisados')) > 0) p++
      var res = String(rx.getString('resultado') || '')
      if (res.length > 2 && res !== '{}') p++
      if (String(rx.getString('origem') || '') !== '') p++
      if (String(rx.getString('status') || '') !== '') p++
      return p
    }

    // ---------- 1. Raio-X duplicado ----------
    var rxs = listar('raio_x', "obra = '" + OBRA_ID + "' && versao = 'v1'", 'created')
    var mantido = null
    if (rxs.length > 0) {
      mantido = rxs[0]
      var melhor = completude(rxs[0])
      for (var i = 1; i < rxs.length; i++) {
        var c = completude(rxs[i])
        if (c > melhor) {
          melhor = c
          mantido = rxs[i]
        }
      }
    }
    if (rxs.length > 1 && mantido) {
      var removidos = []
      for (var j = 0; j < rxs.length; j++) {
        if (rxs[j].id === mantido.id) continue
        try {
          app.delete(rxs[j])
          removidos.push(rxs[j].id)
        } catch (errDel) {
          console.log('APO_MIGR_0030 falha ao apagar raio_x ' + String(errDel).slice(0, 150))
        }
      }
      auditoria(
        'limpeza_raiox_duplicado',
        'ok',
        'obra=' +
          OBRA_ID +
          ' versao=v1 mantido=' +
          mantido.id +
          ' removido=' +
          removidos.join(',') +
          ' total_antes=' +
          rxs.length,
      )
    }

    // ---------- 2. Faixas de preço do registro mantido, em centavos ----------
    if (mantido) {
      var antesMin = Number(mantido.get('faixa_preco_min')) || 0
      var antesMax = Number(mantido.get('faixa_preco_max')) || 0
      var novoMin = antesMin
      var novoMax = antesMax
      var origemValor = 'ajuste_unidade'
      if (antesMin === 0 && antesMax === 0) {
        origemValor = 'tabela_precos_vigente'
        try {
          var obraRef = app.findRecordById('obras', OBRA_ID)
          var palavras = obraRef.getInt('palavras') || 0
          var codigo =
            palavras >= 120000
              ? 'parecer_acima_120k'
              : palavras >= 60000
                ? 'parecer_60k_120k'
                : 'parecer_ate_60k'
          var linha = linhaVigente(codigo)
          if (linha) {
            novoMin = paraCentavos(linha.getInt('preco_min_centavos'))
            novoMax = paraCentavos(linha.getInt('preco_max_centavos'))
          }
        } catch (errRef) {
          console.log('APO_MIGR_0030 faixa_indisponivel ' + String(errRef).slice(0, 150))
        }
      } else {
        novoMin = paraCentavos(antesMin)
        novoMax = paraCentavos(antesMax)
      }
      if (novoMin !== antesMin || novoMax !== antesMax) {
        mantido.set('faixa_preco_min', novoMin)
        mantido.set('faixa_preco_max', novoMax)
        app.save(mantido)
      }
      auditoria(
        'correcao_faixa_preco_raiox',
        'ok',
        'raio_x=' +
          mantido.id +
          ' obra=' +
          OBRA_ID +
          ' origem=' +
          origemValor +
          ' antes=' +
          antesMin +
          '-' +
          antesMax +
          ' depois_centavos=' +
          novoMin +
          '-' +
          novoMax,
      )
    }

    // ---------- 3. Metadados dos arquivos da obra ----------
    var arqs = listar('arquivos', "obra = '" + OBRA_ID + "'", 'created')
    for (var k = 0; k < arqs.length; k++) {
      var arq = arqs[k]
      var tam = Number(arq.get('tamanho_bytes')) || 0
      var hashAtual = String(arq.getString('hash') || '')
      if (tam > 0 && hashAtual !== '') continue
      var nomeArq = String(arq.getString('arquivo') || '')
      if (!nomeArq) continue
      var fsys = null
      var reader = null
      try {
        fsys = app.newFilesystem()
        reader = fsys.getReader(arq.baseFilesPath() + '/' + nomeArq)
        var bytes = typeof reader.readAll === 'function' ? reader.readAll() : reader
        var texto = toString(bytes)
        // Tamanho do binário real (bytes), não do texto decodificado.
        arq.set(
          'tamanho_bytes',
          bytes && bytes.length ? bytes.length : unescape(encodeURIComponent(texto)).length,
        )
        arq.set('nome_original', nomeArq)
        arq.set('hash', $security.sha256(texto))
        arq.set('enviado_em', String(arq.getString('created') || ''))
        app.save(arq)
        auditoria(
          'correcao_metadados_arquivo',
          'ok',
          'arquivo=' +
            arq.id +
            ' obra=' +
            OBRA_ID +
            ' tamanho_bytes=' +
            (Number(arq.get('tamanho_bytes')) || 0),
        )
      } catch (errArq) {
        auditoria('correcao_metadados_arquivo', 'erro', 'arquivo=' + arq.id + ' falhou')
        console.log('APO_MIGR_0030 metadados_falhou ' + String(errArq).slice(0, 150))
      } finally {
        if (reader) reader.close()
        if (fsys) fsys.close()
      }
    }
  },
  (app) => {
    // Reversão: nada é restaurado — remoção de duplicata é destrutiva.
    console.log('APO_MIGR_0030 down: nada a restaurar')
  },
)
