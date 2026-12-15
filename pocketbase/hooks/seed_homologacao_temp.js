//
// pocketbase/hooks/seed_homologacao_temp.js — HOOK EFÊMERO (nunca versionar).
// Semeia dados FICTÍCIOS de homologação: 1 editor + 2 autores verificados,
// perfil autores para os 2 e 1 obra vinculada ao PRIMEIRO autor.
// - Não envia e-mail (criação via $app.save nunca dispara e-mail; setVerified(true)).
// - Idempotente: procura por e-mail/obra antes de criar.
// - Protegido por token (query ?t=..., lido via $os.getenv SEED_HML_TOKEN).
// - Só roda quando APP_ENV != 'producao'.
// APÓS O USO: apagar este arquivo e a variável SEED_HML_TOKEN.
//
routerAdd('GET', '/backend/v1/homologacao/seed', function (e) {
  function ambiente() {
    var v = 'teste'
    try {
      v = $os.getenv('APP_ENV') || 'teste'
    } catch (_) {}
    return v === 'producao' ? 'producao' : 'teste'
  }

  if (ambiente() === 'producao') {
    return e.json(403, { ok: false, erro: 'bloqueado: ambiente de produção' })
  }

  // EFÊMERO: token fixo só durante esta operação (o arquivo é apagado depois).
  var esperado = 'Hml-Token-Temp-77APO'
  var recebido = ''
  try {
    recebido = String(e.requestInfo().query.t || '')
  } catch (_) {}
  if (!esperado || recebido !== esperado) {
    return e.json(401, { ok: false, erro: 'token_invalido' })
  }

  var app = e.app
  var criados = { usuarios: 0, autores: 0, obras: 0 }

  try {
    // 1) usuários verificados (editor, autor 1, autor 2)
    var defs = [
      {
        email: 'editor.hml@apo-hml.test',
        senha: 'Hml-Editor-2026#APO',
        nome: 'Editor Homologação APO',
        papel: 'editor',
      },
      {
        email: 'autor1.hml@apo-hml.test',
        senha: 'Hml-Autor1-2026#APO',
        nome: 'Autora Homologação Um',
        papel: 'autor',
      },
      {
        email: 'autor2.hml@apo-hml.test',
        senha: 'Hml-Autor2-2026#APO',
        nome: 'Autor Homologação Dois',
        papel: 'autor',
      },
    ]
    var usuarios = []
    for (var i = 0; i < defs.length; i++) {
      var u = null
      try {
        u = app.findAuthRecordByEmail('_pb_users_auth_', defs[i].email)
      } catch (_) {}
      if (!u) {
        var nu = new Record(app.findCollectionByNameOrId('_pb_users_auth_'))
        nu.setEmail(defs[i].email)
        nu.setPassword(defs[i].senha)
        nu.setVerified(true)
        nu.set('name', defs[i].nome)
        nu.set('role', defs[i].papel)
        app.save(nu)
        u = nu
        criados.usuarios++
      }
      usuarios.push(u)
    }

    // 2) perfil autores para os DOIS autores
    var perfis = []
    var cidades = ['Belo Horizonte', 'Curitiba']
    for (var a = 0; a < 2; a++) {
      var p = null
      try {
        p = app.findFirstRecordByFilter('autores', "usuario = '" + usuarios[a + 1].id + "'")
      } catch (_) {}
      if (!p) {
        p = new Record(app.findCollectionByNameOrId('autores'))
        p.set('usuario', usuarios[a + 1].id)
        p.set('nome_completo', defs[a + 1].nome)
        p.set('cidade', cidades[a])
        app.save(p)
        criados.autores++
      }
      perfis.push(p)
    }

    // 3) obra fictícia vinculada ao PRIMEIRO autor (perfil perfis[0])
    var obra = null
    var existentes = app.findRecordsByFilter('obras', "autor = '" + perfis[0].id + "'", '', 1, 0)
    if (existentes.length === 0) {
      obra = new Record(app.findCollectionByNameOrId('obras'))
      obra.set('autor', perfis[0].id)
      obra.set('titulo', 'As Marés de Itapema')
      obra.set('subtitulo', 'romance')
      obra.set('genero', 'Ficção literária')
      obra.set(
        'sinopse',
        'Uma cartógrafa aposentada volta à vila onde cresceu e descobre que o mar guarda mapas que ninguém desenhou.',
      )
      obra.set('palavras', 58400)
      obra.set('estado', 'rascunho')
      app.save(obra)
      criados.obras++
    } else {
      obra = existentes[0]
    }

    return e.json(200, {
      ok: true,
      ambiente: ambiente(),
      criados: criados,
      usuarios: [
        { id: usuarios[0].id, email: defs[0].email, papel: defs[0].papel },
        { id: usuarios[1].id, email: defs[1].email, papel: defs[1].papel },
        { id: usuarios[2].id, email: defs[2].email, papel: defs[2].papel },
      ],
      perfis: [
        { id: perfis[0].id, nome: defs[1].nome },
        { id: perfis[1].id, nome: defs[2].nome },
      ],
      obra: { id: obra.id, titulo: obra.getString('titulo'), autor_perfil: perfis[0].id },
    })
  } catch (err) {
    return e.json(500, {
      ok: false,
      erro: String(err && err.message ? err.message : err).slice(0, 300),
    })
  }
})
