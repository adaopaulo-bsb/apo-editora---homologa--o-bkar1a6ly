// pocketbase/migrations/0025_recados_regras_acesso.js
//
// Ajuste de regras de acesso da coleção `recados` (correção sobre a 0024).
//
// Regra do usuário:
//  - ver    = autor da obra, editor ou admin   (list/view já corretos — regrava
//    idempotente para garantir o mesmo texto em qualquer cópia da base)
//  - criar  = editor ou admin, com autor_recado = quem está logado
//    (a 0024 aceitava também role 'autor' — brecha fechada aqui; o vínculo
//    autor_recado = @request.auth.id impede marcar outro usuário como remetente)
//  - editar e apagar = admin (a 0024 deixava null = bloqueado para todos os
//    usuários comuns; agora explícito para admin)
//
// Idempotente: carrega a coleção e regrava as regras — rodar duas vezes dá no
// mesmo resultado. Não cria nem remove campos.
//
migrate(
  (app) => {
    const recados = app.findCollectionByNameOrId('recados')

    const regraVer =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"

    recados.listRule = regraVer
    recados.viewRule = regraVer
    recados.createRule =
      "(@request.auth.role = 'admin' || @request.auth.role = 'editor') && autor_recado = @request.auth.id"
    recados.updateRule = "@request.auth.role = 'admin'"
    recados.deleteRule = "@request.auth.role = 'admin'"

    app.save(recados)
  },
  (app) => {
    // down: volta ao estado deixado pela 0024.
    const recados = app.findCollectionByNameOrId('recados')
    recados.listRule =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
    recados.viewRule = recados.listRule
    recados.createRule =
      "@request.auth.role = 'admin' || @request.auth.role = 'editor' || @request.auth.role = 'autor'"
    recados.updateRule = null
    recados.deleteRule = null
    app.save(recados)
  },
)
