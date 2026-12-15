//
// 0028_raio_x_editor_le.js — o EDITOR volta a poder ler o Raio-X das obras.
//
// Contexto: a migração 0022 (item 8) restringiu a leitura da coleção raio_x ao
// autor da obra e ao admin, e o editor deixou de listar. Com isso a ficha da
// obra na área do editor não mostrava o resultado do Raio-X (nem a nota), e o
// editor não conseguia aprofundar a análise a partir dele.
//
// Esta migração restabelece o acesso de LEITURA do editor (list e view). O autor
// continua vendo só os Raio-X das próprias obras; criar, alterar e apagar seguem
// bloqueados (só o backend cria). Idempotente: define as regras de forma absoluta.
//
migrate(
  (app) => {
    var rx = app.findCollectionByNameOrId('raio_x')
    var regra =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
    rx.listRule = regra
    rx.viewRule = regra
    app.save(rx)
  },
  (app) => {
    // Reversão: volta à regra da 0022 (autor da obra e admin).
    var rx = app.findCollectionByNameOrId('raio_x')
    var regra =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin')"
    rx.listRule = regra
    rx.viewRule = regra
    app.save(rx)
  },
)
