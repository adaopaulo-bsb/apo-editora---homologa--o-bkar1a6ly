//
// pocketbase/hooks/arquivos_raio_x.js — módulo raio-x, gatilho.
// Ao criar um registro em "arquivos" com tipo "manuscrito", cria
// automaticamente um job raio_x pendente para a obra. O processamento em
// etapas é do cron apoJobsProcessar (jobs_processor.js).
//
// Limite de Raio-X gratuitos: config raio_x_gratuitos_por_conta (semeado com
// 2, editável no painel). Aplicado AQUI, no servidor, na criação do job:
// conta os registros raio_x anteriores das obras do autor (autor_id no
// usuário dono da obra; reserva: obra.autor.usuario). Ao tentar exceder o
// limite, o job NÃO é criado e a auditoria registra a recusa — o create do
// arquivo em si não é desfeito (o upload permanece válido).
//
// Idempotente: se já existe job raio_x pendente/executando para a mesma
// obra, não duplica (o arquivo novo só é logado como não vinculado).
//
// IMPORTANTE (Skip Cloud): callbacks do JSVM executam em outra VM — toda
// função auxiliar é declarada DENTRO do callback.
//

onRecordAfterCreateSuccess(function (e) {
  // Mensagem EXATA da recusa (pedido do usuário, com o número no meio).
  function mensagemLimite(limite) {
    return 'Você já usou seus ' + limite + ' Raio-X gratuitos. Para continuar, fale com um editor.'
  }
  // Lê um valor da coleção config (chave/valor). Ausente/erro ⇒ padrao.
  function configValor(app, chave, padrao) {
    try {
      var cfg = app.findFirstRecordByFilter('config', "chave = '" + chave + "'")
      var v = String(cfg.getString('valor') || '')
      return v === '' ? padrao : v
    } catch (_) {
      return padrao
    }
  }
  // Log padrão do projeto: só ids, ação e resultado. PROIBIDO registrar
  // conteúdo de manuscrito ou texto extraído.
  function logAcao(app, usuarioId, acao, resultado, detalhe) {
    console.log(
      'APO_LOG ' +
        JSON.stringify({
          data: new Date().toISOString(),
          usuario: usuarioId || null,
          acao: acao,
          resultado: resultado,
          detalhe: detalhe || '',
        }),
    )
    try {
      var record = new Record(app.findCollectionByNameOrId('auditoria'))
      if (usuarioId) record.set('usuario', usuarioId)
      record.set('acao', String(acao).slice(0, 100))
      record.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
      record.set('detalhe', String(detalhe || '').slice(0, 500))
      app.save(record)
    } catch (err) {
      console.log(
        'APO_LOG_FALHA_AUDITORIA ' + String(err && err.message ? err.message : err).slice(0, 200),
      )
    }
  }

  // Metadados do arquivo recebido (tamanho, nome, hash e envio), lidos do
  // binário armazenado. Falha aqui NÃO derruba o gatilho do job.
  // Só ids e números vão para o log — nunca conteúdo.
  function preencherMetadados(app, record) {
    var fsys = null
    var reader = null
    try {
      var nomeArq = String(record.getString('arquivo') || '')
      if (!nomeArq) return
      fsys = app.newFilesystem()
      reader = fsys.getReader(record.baseFilesPath() + '/' + nomeArq)
      var bytes = typeof reader.readAll === 'function' ? reader.readAll() : reader
      var texto = toString(bytes)
      if (typeof texto !== 'string' || texto.length === 0) return
      // Tamanho do binário real (bytes), não do texto decodificado.
      record.set(
        'tamanho_bytes',
        bytes && bytes.length ? bytes.length : unescape(encodeURIComponent(texto)).length,
      )
      record.set('nome_original', nomeArq)
      record.set('hash', $security.sha256(texto))
      record.set('enviado_em', String(record.getString('created') || ''))
      app.save(record)
    } catch (errMeta) {
      console.log(
        'APO_ARQ metadados_falhou arquivo=' +
          record.id +
          ' motivo=' +
          String(errMeta && errMeta.message ? errMeta.message : errMeta).slice(0, 120),
      )
    } finally {
      if (reader) reader.close()
      if (fsys) fsys.close()
    }
  }

  try {
    preencherMetadados(e.app, e.record)
  } catch (_) {}

  try {
    var tipo = ''
    try {
      tipo = e.record.getString('tipo')
    } catch (_) {}

    if (tipo === 'manuscrito') {
      var obraId = e.record.getString('obra')
      // Autor da conta: dono da obra (obras.autor_id ⇒ users.id). Sem obra,
      // não há a quem imputar o limite — segue sem job.
      var autorId = ''
      try {
        var obra = e.app.findRecordById('obras', obraId)
        autorId = obra.getString('autor_id') || ''
      } catch (_) {}

      if (!obraId) {
        logAcao(e.app, null, 'raio_x_job_gatilho', 'erro', 'arquivo sem obra; job não criado')
      } else {
        // Idempotência: já há job raio_x em aberto (pendente/executando)
        // para esta obra? Então não duplica.
        var abertos = e.app.findRecordsByFilter(
          'jobs',
          "obra = '" +
            obraId +
            "' && tipo = 'raio_x' && (estado = 'pendente' || estado = 'executando')",
          '-created',
          1,
          0,
        )
        if (abertos.length > 0) {
          logAcao(
            e.app,
            null,
            'raio_x_job_gatilho',
            'ok',
            'job raio_x já em aberto; não duplicado job=' + abertos[0].id + ' obra=' + obraId,
          )
        } else {
          // Limite de Raio-X gratuitos por conta (config, editável). Conta
          // quantas análises (registros raio_x) o autor JÁ tem; se já atingiu
          // o limite, o job não é criado — o usuário recebe o aviso no app
          // (o RaioX.tsx consulta config raio_x_gratuitos_por_conta e o
          // próprio histórico) e a auditoria registra a recusa.
          var limite = 2
          try {
            var cfgLim = parseInt(configValor(e.app, 'raio_x_gratuitos_por_conta', ''), 10)
            if (!isNaN(cfgLim) && cfgLim >= 0) limite = cfgLim
          } catch (_) {}
          var usadas = 0
          try {
            var rx = e.app.findRecordsByFilter(
              'raio_x',
              "autor = '" + autorId + "'",
              '-created',
              500,
              0,
            )
            usadas = rx.length
          } catch (_) {}
          if (usadas >= limite) {
            logAcao(
              e.app,
              autorId,
              'raio_x_limite_gratuito',
              'recusado',
              'autor=' +
                autorId +
                ' usadas=' +
                usadas +
                ' limite=' +
                limite +
                ' arquivo=' +
                e.record.id +
                ' — ' +
                mensagemLimite(limite),
            )
          } else {
            var job = new Record(e.app.findCollectionByNameOrId('jobs'))
            job.set('obra', obraId)
            job.set('tipo', 'raio_x')
            job.set('estado', 'pendente')
            job.set('tentativas', 0)
            job.set('etapa_indice', 0)
            e.app.save(job)
            logAcao(
              e.app,
              autorId,
              'raio_x_job_criado',
              'ok',
              'job=' + job.id + ' obra=' + obraId + ' arquivo=' + e.record.id,
            )
          }
        }
      }
    }
  } catch (err) {
    // Falha do gatilho NÃO derruba o create do arquivo: registra e segue.
    console.log(
      'APO_JOB erro_no_gatilho ' + String(err && err.message ? err.message : err).slice(0, 300),
    )
    try {
      logAcao(
        e.app,
        null,
        'raio_x_job_gatilho',
        'erro',
        'falha ao criar job raio_x para o arquivo=' + e.record.id,
      )
    } catch (_) {}
  }

  // Hook "afterCreateSuccess": pós-commit — a gravação já ocorreu; chamado
  // para encadear a resposta normalmente.
  e.next()
}, 'arquivos')
