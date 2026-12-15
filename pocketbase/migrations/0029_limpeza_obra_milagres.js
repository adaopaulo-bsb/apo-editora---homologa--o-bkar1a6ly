//
// 0029_limpeza_obra_milagres.js — limpeza cirúrgica em PRODUÇÃO
// (rodada 2026-12-02), seguindo o padrão idempotente da 0027.
//
// Apaga EXATAMENTE dois registros:
//   1. A obra ngrzk7381palvwi ("Milagres acontecem no caminho", Tati Iara
//      Pereira Rocha) e os registros dependentes DELA (jobs, arquivos,
//      questionários, raio_x, métricas, entregas, pedidos, contatos,
//      designações, recados, etapas de seus pedidos).
//   2. O registro em arquivos em5d6lfutazk3o7 (manuscrito vazio
//      tamanho_bytes=0), incluindo o binário armazenado.
//
// Proteções:
//   - Aborta sem apagar NADA se a obra existir com outro título (nunca apagar
//     obra errada por reexecução) ou se Tati (figadoecoracao@gmail.com)
//     não existir.
//   - Idempotente: se a obra ou o arquivo já não existirem, segue sem falhar
//     e registra na auditoria que não estavam presentes.
//   - NÃO apaga a conta da Tati, nem outras obras/arquivos, nem chaves de
//     config (a fila "promover_para_editor:..." não é mencionada aqui).
//
migrate(
  (app) => {
    var OBRA_ID = 'ngrzk7381palvwi'
    var OBRA_TITULO = 'Milagres acontecem no caminho'
    var ARQUIVO_ID = 'em5d6lfutazk3o7'
    var EMAIL_TATI = 'figadoecoracao@gmail.com'

    function achar(colecao, filtro) {
      try {
        return app.findFirstRecordByFilter(colecao, filtro)
      } catch (_) {
        return null
      }
    }

    function listar(colecao, filtro) {
      try {
        return app.findRecordsByFilter(colecao, filtro, '', 200, 0)
      } catch (_) {
        return []
      }
    }

    function apagarRegistro(rec, contador, colecao) {
      try {
        app.delete(rec)
        contador[colecao] = (contador[colecao] || 0) + 1
        return true
      } catch (err) {
        console.log(
          'APO_LIMPEZA_0029 falha ' + colecao + '=' + rec.id + ' ' + String(err).slice(0, 150),
        )
        return false
      }
    }

    function auditoria(acao, resultado, detalhe) {
      try {
        var rec = new Record(app.findCollectionByNameOrId('auditoria'))
        rec.set('acao', String(acao).slice(0, 100))
        rec.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        rec.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(rec)
      } catch (err) {
        console.log('APO_LIMPEZA_0029 falha auditoria ' + String(err).slice(0, 150))
      }
    }

    // ---------- proteção: Tati deve existir ----------
    var tati = achar('users', "email = '" + EMAIL_TATI + "'")
    if (!tati) {
      auditoria('limpeza_obra_milagres', 'erro', 'abortado: Tati ausente — nada apagado')
      return
    }

    var removidos = {}

    // ---------- obra alvo (checar título ANTES de apagar) ----------
    var obra = null
    try {
      obra = app.findRecordById('obras', OBRA_ID)
    } catch (_) {
      obra = null
    }

    if (obra) {
      var tituloAtual = String(obra.getString('titulo') || '')
      if (tituloAtual !== OBRA_TITULO) {
        auditoria(
          'limpeza_obra_milagres',
          'erro',
          'abortado: obra ' +
            OBRA_ID +
            ' existe com título inesperado ("' +
            tituloAtual.slice(0, 80) +
            '") — nada apagado',
        )
        return
      }
    }

    // ---------- arquivo alvo ----------
    var arquivo = null
    try {
      arquivo = app.findRecordById('arquivos', ARQUIVO_ID)
    } catch (_) {
      arquivo = null
    }

    if (arquivo) {
      // dependente direto do arquivo
      var metPorArquivo = listar('metricas_obra', "arquivo_id = '" + ARQUIVO_ID + "'")
      for (var m = 0; m < metPorArquivo.length; m++) {
        apagarRegistro(metPorArquivo[m], removidos, 'metricas_obra')
      }
      var entPorArquivo = listar('entregas', "arquivo_id = '" + ARQUIVO_ID + "'")
      for (var e = 0; e < entPorArquivo.length; e++) {
        apagarRegistro(entPorArquivo[e], removidos, 'entregas')
      }
      // binário armazenado: limpa o campo file (apaga do storage) antes de apagar
      try {
        arquivo.set('arquivo', '')
        app.save(arquivo)
      } catch (errFile) {
        console.log(
          'APO_LIMPEZA_0029 falha ao limpar campo arquivo: ' + String(errFile).slice(0, 150),
        )
      }
      if (apagarRegistro(arquivo, removidos, 'arquivos')) {
        removidos['arquivo_binario'] = 1
      }
    }

    if (obra) {
      // etapas e itens ligados aos pedidos da obra (etapas/itens não têm campo
      // obra — casar por id em JS; o filtro do PB não tem "IN")
      var pedidosObra = listar('pedidos', "obra = '" + OBRA_ID + "'")
      var idsItens = {}
      for (var p = 0; p < pedidosObra.length; p++) {
        var itens = listar('pedido_itens', "pedido_id = '" + pedidosObra[p].id + "'")
        for (var it = 0; it < itens.length; it++) {
          idsItens[itens[it].id] = true
          apagarRegistro(itens[it], removidos, 'pedido_itens')
        }
      }
      var todasEtapas = listar('etapas', "id != ''")
      for (var t = 0; t < todasEtapas.length; t++) {
        var itemEtapa = String(todasEtapas[t].getString('pedido_item_id') || '')
        if (itemEtapa && idsItens[itemEtapa]) {
          apagarRegistro(todasEtapas[t], removidos, 'etapas')
        }
      }
      for (var p2 = 0; p2 < pedidosObra.length; p2++) {
        apagarRegistro(pedidosObra[p2], removidos, 'pedidos')
      }

      // dependentes diretos da obra
      var colecoesPorObra = [
        'questionarios',
        'jobs',
        'raio_x',
        'metricas_obra',
        'entregas',
        'contatos_comerciais',
        'designacoes',
        'recados',
        'arquivos',
      ]
      for (var c = 0; c < colecoesPorObra.length; c++) {
        var nomeColecao = colecoesPorObra[c]
        var dependentes = listar(nomeColecao, "obra = '" + OBRA_ID + "'")
        for (var d = 0; d < dependentes.length; d++) {
          if (nomeColecao === 'arquivos') {
            var depArq = dependentes[d]
            try {
              depArq.set('arquivo', '')
              app.save(depArq)
            } catch (_) {}
          }
          apagarRegistro(dependentes[d], removidos, nomeColecao)
        }
      }

      if (apagarRegistro(obra, removidos, 'obras')) {
        removidos['obras'] = (removidos['obras'] || 0) + 1
      }
    }

    // ---------- verificação pós ----------
    var obraDepois = achar('obras', "id = '" + OBRA_ID + "'")
    var arquivoDepois = achar('arquivos', "id = '" + ARQUIVO_ID + "'")
    var tatiDepois = achar('users', "email = '" + EMAIL_TATI + "'")

    var resumo = 'data=' + new Date().toISOString()
    resumo += ' obra_existe_antes=' + (obra ? 'sim' : 'NAO — nao estava presente')
    resumo += ' arquivo_existe_antes=' + (arquivo ? 'sim' : 'NAO — nao estava presente')
    resumo += ' removidos=' + JSON.stringify(removidos || {})
    resumo += ' obra_depois=' + (obraDepois ? 'sim' : 'nao')
    resumo += ' arquivo_depois=' + (arquivoDepois ? 'sim' : 'nao')
    resumo += ' tati=' + (tatiDepois ? tatiDepois.id : 'x')

    var ok =
      !obraDepois && !arquivoDepois && !!tatiDepois && (obra || arquivo)
        ? 'ok'
        : obra || arquivo
          ? 'erro'
          : 'ok'
    auditoria('limpeza_obra_milagres', ok, resumo)
  },
  (app) => {
    // Reversão: nada é restaurado — exclusão de dados é destrutiva.
    console.log('APO_LIMPEZA_0029 down: nada a restaurar')
  },
)
