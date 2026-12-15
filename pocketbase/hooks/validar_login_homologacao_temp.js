//
// pocketbase/hooks/validar_login_homologacao_temp.js — TEMPORÁRIO (só homologação).
// Cron efêmero (roda a cada minuto) que valida o login com senha dos 3 usuários
// de homologação via $http contra a própria instância e grava o resultado na
// coleção 'config' (chave 'hml_validacao_login'). DEVE SER APAGADO após a
// validação — nunca versionado. Nunca registra senhas, apenas e-mail e resultado.
//

cronAdd('hmlValidarLogin', '* * * * *', function () {
  var urlBase = ''
  try {
    urlBase = $os.getenv('PB_INSTANCE_URL') || ''
  } catch (_) {}

  var resultados = []
  var tentativas = [
    { email: 'editor.hml@apo-hml.test', senha: 'Hml-Editor-2026#APO', papelEsperado: 'editor' },
    { email: 'autor1.hml@apo-hml.test', senha: 'Hml-Autor1-2026#APO', papelEsperado: 'autor' },
    { email: 'autor2.hml@apo-hml.test', senha: 'Hml-Autor2-2026#APO', papelEsperado: 'autor' },
  ]

  if (!urlBase) {
    resultados.push({ email: '(sem PB_INSTANCE_URL)', ok: false, erro: 'env ausente' })
  } else {
    for (var i = 0; i < tentativas.length; i++) {
      var c = tentativas[i]
      try {
        var res = $http.send({
          url: urlBase + '/api/collections/users/auth-with-password',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identity: c.email, password: c.senha }),
        })
        var corpo = {}
        try {
          corpo = JSON.parse(res.raw)
        } catch (_) {}
        if (res.statusCode === 200 && corpo.token && corpo.record && corpo.record.id) {
          var papelOk = String(corpo.record.role || '') === c.papelEsperado
          resultados.push({
            email: c.email,
            ok: true,
            verified: !!corpo.record.verified,
            role: String(corpo.record.role || ''),
            papelEsperado: c.papelEsperado,
            papelOk: papelOk,
            userId: String(corpo.record.id),
          })
        } else {
          resultados.push({
            email: c.email,
            ok: false,
            status: res.statusCode,
            erro: String(res.raw || '').slice(0, 200),
          })
        }
      } catch (err) {
        resultados.push({
          email: c.email,
          ok: false,
          erro: String(err && err.message ? err.message : err).slice(0, 200),
        })
      }
    }
  }

  try {
    var valor = JSON.stringify({
      data: new Date().toISOString(),
      resultados: resultados,
    })
    var existente = null
    try {
      existente = $app.findFirstRecordByFilter('config', "chave = 'hml_validacao_login'")
    } catch (_) {}
    if (existente) {
      existente.set('valor', valor)
      $app.save(existente)
    } else {
      var novo = new Record($app.findCollectionByNameOrId('config'))
      novo.set('chave', 'hml_validacao_login')
      novo.set('valor', valor)
      $app.save(novo)
    }
    console.log('HML_VALIDACAO ' + valor)
  } catch (err) {
    console.log('HML_VALIDACAO_FALHA_GRAVAR ' + String(err && err.message ? err.message : err))
  }
})
