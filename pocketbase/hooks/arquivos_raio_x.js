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
      // Transação curta: reconsulta titularidade e considera as reservas em
      // aberto, evitando ultrapassar o limite por envios simultâneos.
      e.app.runInTransaction(function (tx) {
        var obra = tx.findRecordById('obras', obraId)
        var autorId = obra.getString('autor_id') || ''
        if (!autorId && obra.getString('autor')) {
          autorId = tx.findRecordById('autores', obra.getString('autor')).getString('usuario')
        }
        if (!autorId || obra.getBool('exclusao_logica')) {
          logAcao(tx, null, 'raio_x_job_gatilho', 'erro', 'obra sem titular válido; job não criado')
          return
        }
        var abertos = tx.findRecordsByFilter(
          'jobs',
          "obra = {:obra} && tipo = 'raio_x' && (estado = 'pendente' || estado = 'executando')",
          '', 1, 0, { obra: obraId }
        )
        if (abertos.length) {
          logAcao(tx, autorId, 'raio_x_job_gatilho', 'ok', 'job já em aberto; não duplicado')
          return
        }
        var limite = 2
        var cfgLim = Number(configValor(tx, 'raio_x_gratuitos_por_conta', '2'))
        if (Number.isSafeInteger(cfgLim) && cfgLim >= 0) limite = cfgLim
        // A titularidade está em obras, não em raio_x. Sem um campo autor na
        // coleção de análises, o filtro anterior falhava e liberava o limite.
        var dono = "(obra.autor_id = {:autor} || (obra.autor_id = '' && obra.autor.usuario = {:autor}))"
        var params = { autor: autorId }
        var raios = tx.findRecordsByFilter('raio_x', dono, '', 0, 0, params)
        // O processador produz somente v1 por obra: não iniciar análise repetida.
        if (raios.some(function (r) { return r.getString('obra') === obraId && r.getString('versao') === 'v1' })) {
          logAcao(tx, autorId, 'raio_x_job_gatilho', 'ok', 'obra já analisada; não duplicada')
          return
        }
        var reservados = tx.findRecordsByFilter(
          'jobs',
          dono + " && tipo = 'raio_x' && (estado = 'pendente' || estado = 'executando')",
          '', 0, 0, params
        )
        var jaContados = new Set(raios.map(function (r) { return r.getString('obra') }))
        var reservas = new Set(reservados.map(function (r) { return r.getString('obra') }).filter(function (id) { return !jaContados.has(id) }))
        var usadas = raios.length + reservas.size
        if (usadas >= limite) {
          logAcao(tx, autorId, 'raio_x_limite_gratuito', 'recusado', mensagemLimite(limite))
          return
        }
        var job = new Record(tx.findCollectionByNameOrId('jobs'))
        job.set('obra', obraId)
        job.set('arquivo', e.record.id)
        job.set('tipo', 'raio_x')
        job.set('estado', 'pendente')
        job.set('tentativas', 0)
        job.set('etapa_indice', 0)
        tx.save(job)
        logAcao(tx, autorId, 'raio_x_job_criado', 'ok', 'job=' + job.id + ' obra=' + obraId + ' arquivo=' + e.record.id)
      })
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


// Consulta de cota sem alterar dados. Usa a mesma relação e reserva do gatilho.
// Funções são locais ao callback do JSVM, não dependem de require/VM global.
routerAdd('GET', '/backend/v1/raio-x/cota', function (e) {
  if (!e.auth || !e.auth.getBool('verified') || e.auth.getString('role') !== 'autor')
    return e.json(403, { message: 'Entre com uma conta de autor verificada.' })
  var autorId = e.auth.id
  var app = e.app
  var limite = 2
  try {
    var cfg = app.findFirstRecordByFilter('config', "chave = 'raio_x_gratuitos_por_conta'")
    var raw = cfg.getString('valor')
    var n = Number(raw)
    if (raw !== '' && Number.isSafeInteger(n) && n >= 0) limite = n
  } catch (_) {}
  try {
    var dono = "(obra.autor_id = {:autor} || (obra.autor_id = '' && obra.autor.usuario = {:autor}))"
    var params = { autor: autorId }
    var raios = app.findRecordsByFilter('raio_x', dono, '', 0, 0, params)
    var jobs = app.findRecordsByFilter('jobs', dono + " && tipo = 'raio_x' && (estado = 'pendente' || estado = 'executando')", '', 0, 0, params)
    var jaContados = new Set(raios.map(function (r) { return r.getString('obra') }))
    var reservas = new Set(jobs.map(function (r) { return r.getString('obra') }).filter(function (id) { return !jaContados.has(id) }))
    var data = { limite: limite, usadas: raios.length + reservas.size }
    var obraId = e.request.url.query().get('obra')
    if (obraId) {
      var obras = app.findRecordsByFilter('obras', "id = {:obra} && (autor_id = {:autor} || (autor_id = '' && autor.usuario = {:autor}))", '', 1, 0, { obra: obraId, autor: autorId })
      if (!obras.length || obras[0].getBool('exclusao_logica')) return e.json(404, { message: 'Obra não encontrada.' })
      data.situacao = jaContados.has(obraId) ? 'pronto' : reservas.has(obraId) ? 'em_analise' : data.usadas >= limite ? 'limite' : 'sem_job'
    }
    return e.json(200, data)
  } catch (_) {
    return e.json(503, { message: 'Não foi possível confirmar a cota de Raio-X agora.' })
  }
}, $apis.requireAuth())
