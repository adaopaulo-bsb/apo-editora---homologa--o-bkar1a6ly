// pocketbase/migrations/0024_fase6_entregas_recados.js
//
// Migração Fase 6: entregas completas + recados + regras de obra/pedidos.
// Idempotente: cada campo/índice só é adicionado se ainda não existir; as
// coleções novas só são criadas quando ausentes.
//
// Resumo:
// 1. obras: + etapas_contratadas (json — lista de códigos), prazos_etapas
//    (json — {codigo: AAAA-MM-DD}); autor NÃO pode mais editar estado,
//    etapas_contratadas nem prazos_etapas (só editor/admin).
// 2. entregas: + obra (relação, obrigatória), titulo (texto), arquivo (file
//    até 25 MB: pdf/doc/docx/jpg/png), precisa_aprovacao (bool), status
//    (select), comentario_autor (texto 4000), anexo_autor (file opcional),
//    respondida_em (date); etapa_id e arquivo_id deixam de ser obrigatórios;
//    regras: ver = autor da obra/editor/admin; criar e editar = editor/admin;
//    apagar = admin.
// 3. recados: coleção nova (obra, autor_recado, texto; mesmas regras de ver).
// 4. pedidos: create liberada também para editor.
// EMAIL: a notificação por e-mail é enviada pelo hook (pocketbase/hooks/
// avisos_autor.js) usando o envio nativo do Skip Cloud ($os.getenv
// SMTP/skip mail) — sem biblioteca externa e sem conteúdo de arquivo/recado
// na mensagem (ver comentário do hook).
//
migrate(
  (app) => {
    // ------------------------------------------------------------------ obras
    const obras = app.findCollectionByNameOrId('obras')

    function garantirCampo(col, construtor, nome) {
      if (!col.fields.getByName(nome)) col.fields.add(construtor)
    }

    garantirCampo(
      obras,
      new JSONField({ name: 'etapas_contratadas', maxSize: 20000 }),
      'etapas_contratadas',
    )
    garantirCampo(obras, new JSONField({ name: 'prazos_etapas', maxSize: 20000 }), 'prazos_etapas')

    // Brecha de fluxo: o autor não pode alterar estado, etapas_contratadas nem
    // prazos_etapas — só editor/admin. updateRule de obras (era autor OU
    // editor/admin) fica restrita aos papéis da casa; o autor continua podendo
    // criar obras e lê-las (createRule/listRule/viewRule intocadas).
    obras.updateRule = "@request.auth.role = 'admin' || @request.auth.role = 'editor'"

    app.save(obras)

    // --------------------------------------------------------------- entregas
    const entregas = app.findCollectionByNameOrId('entregas')
    const etapasCol = app.findCollectionByNameOrId('etapas')
    const obrasCol = app.findCollectionByNameOrId('obras')

    // etapa_id deixa de ser obrigatório (o pedido torna etapa_id e arquivo_id
    // opcionais). Para reverter a exigência, regravamos o campo como opcional:
    // no PocketBase, remover e re-adicionar preserva o nome; a relação etapas
    // mantém o mesmo collectionId, então regravamos só o required via nova
    // RelationField (mesmo collectionId) — mas o PocketBase não permite trocar
    // o collectionId de uma relação existente; para manter o campo com o mesmo
    // id de campo, removemos e re-adicionamos o campo INTEIRO.
    try {
      // 1) guarda os valores existentes
      const comEtapa = app.findRecordsByFilter('entregas', 'etapa_id != ""', '', 200, 0)
      const valoresEtapa = comEtapa.map((r) => ({
        id: r.id,
        etapa: r.getString('etapa_id') || '',
        arquivo: r.getString('arquivo_id') || '',
      }))
      // 2) remove o campo e o re-adiciona opcional
      entregas.fields.removeByName('etapa_id')
      entregas.fields.add(
        new RelationField({
          name: 'etapa_id',
          collectionId: etapasCol.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
      app.save(entregas)
      // 3) restaura os valores
      for (var i = 0; i < valoresEtapa.length; i++) {
        const v = valoresEtapa[i]
        if (!v.etapa) continue
        const rec = app.findRecordById('entregas', v.id)
        rec.set('etapa_id', v.etapa)
        app.save(rec)
      }
    } catch (errEtapa) {
      // Campo etapa_id ausente em uma base nova: cria direto (opcional).
      if (!entregas.fields.getByName('etapa_id')) {
        entregas.fields.add(
          new RelationField({
            name: 'etapa_id',
            collectionId: etapasCol.id,
            maxSelect: 1,
            cascadeDelete: false,
          }),
        )
        app.save(entregas)
      }
    }

    const novos = [
      {
        nome: 'obra',
        campo: () =>
          new RelationField({
            name: 'obra',
            required: true,
            collectionId: obrasCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          }),
      },
      { nome: 'titulo', campo: () => new TextField({ name: 'titulo', max: 300 }) },
      {
        nome: 'arquivo',
        campo: () =>
          new FileField({
            name: 'arquivo',
            maxSelect: 1,
            maxSize: 26214400, // 25 MB
            mimeTypes: [
              'application/pdf',
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'image/jpeg',
              'image/png',
            ],
          }),
      },
      { nome: 'precisa_aprovacao', campo: () => new BoolField({ name: 'precisa_aprovacao' }) },
      {
        nome: 'status',
        campo: () =>
          new SelectField({
            name: 'status',
            values: ['enviada', 'aguardando_autor', 'aprovada', 'ajustes_pedidos'],
            maxSelect: 1,
          }),
      },
      {
        nome: 'comentario_autor',
        campo: () => new TextField({ name: 'comentario_autor', max: 4000 }),
      },
      {
        nome: 'anexo_autor',
        campo: () =>
          new FileField({
            name: 'anexo_autor',
            maxSelect: 1,
            maxSize: 26214400, // 25 MB
            mimeTypes: [
              'application/pdf',
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'image/jpeg',
              'image/png',
            ],
          }),
      },
      { nome: 'respondida_em', campo: () => new DateField({ name: 'respondida_em' }) },
    ]

    for (var n = 0; n < novos.length; n++) {
      const item = novos[n]
      if (entregas.fields.getByName(item.nome)) continue
      entregas.fields.add(item.campo())
    }

    // Regras (pedido 2): ver = autor da obra/editor/admin; criar e editar =
    // editor/admin; apagar = admin. A verificação do AUTOR usa o campo obra
    // (novo) OU o caminho antigo via etapa_id — registros de épocas diferentes.
    entregas.listRule =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || etapa_id.pedido_item_id.pedido_id.obra.autor_id = @request.auth.id || etapa_id.pedido_item_id.pedido_id.obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
    entregas.viewRule = entregas.listRule
    entregas.createRule = "@request.auth.role = 'admin' || @request.auth.role = 'editor'"
    entregas.updateRule = "@request.auth.role = 'admin' || @request.auth.role = 'editor'"
    entregas.deleteRule = "@request.auth.role = 'admin'"

    app.save(entregas)

    // Indexes de entregas (addIndex é idempotente)
    entregas.addIndex('idx_entregas_obra', false, 'obra', '')

    app.save(entregas)

    // ---------------------------------------------------------------- recados
    // Coleção nova; se um dia existir (base restaurada), não recria.
    var recados = null
    try {
      recados = app.findCollectionByNameOrId('recados')
    } catch (_) {}

    if (!recados) {
      recados = new Collection({
        name: 'recados',
        type: 'base',
        listRule:
          "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')",
        viewRule:
          "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')",
        createRule:
          "@request.auth.role = 'admin' || @request.auth.role = 'editor' || @request.auth.role = 'autor'",
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'obra',
            type: 'relation',
            required: true,
            collectionId: obrasCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'autor_recado',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
          },
          { name: 'texto', type: 'text', required: true, max: 2000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_recados_obra_created ON recados (obra, created DESC)',
          'CREATE INDEX idx_recados_autor_recado ON recados (autor_recado)',
        ],
      })
      app.save(recados)
    }

    // ---------------------------------------------------------------- pedidos
    // Editor também cria (registro do orçamento aprovado); autor continua sem.
    const pedidos = app.findCollectionByNameOrId('pedidos')
    pedidos.createRule = "@request.auth.role = 'admin' || @request.auth.role = 'editor'"
    app.save(pedidos)
  },
  (app) => {
    // down: desfaz o que a up adicionou.
    const entregas = app.findCollectionByNameOrId('entregas')
    for (const nome of [
      'obra',
      'titulo',
      'arquivo',
      'precisa_aprovacao',
      'status',
      'comentario_autor',
      'anexo_autor',
      'respondida_em',
    ]) {
      if (entregas.fields.getByName(nome)) entregas.fields.removeByName(nome)
    }
    entregas.listRule =
      "@request.auth.id != '' && (etapa_id.pedido_item_id.pedido_id.obra.autor_id = @request.auth.id || etapa_id.pedido_item_id.pedido_id.obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
    entregas.viewRule = entregas.listRule
    entregas.createRule = "@request.auth.role = 'admin' || @request.auth.role = 'editor'"
    entregas.updateRule =
      "@request.auth.id != '' && (etapa_id.pedido_item_id.pedido_id.obra.autor_id = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
    entregas.deleteRule = "@request.auth.role = 'admin'"
    entregas.removeIndex('idx_entregas_obra')
    app.save(entregas)

    const obras = app.findCollectionByNameOrId('obras')
    if (obras.fields.getByName('etapas_contratadas'))
      obras.fields.removeByName('etapas_contratadas')
    if (obras.fields.getByName('prazos_etapas')) obras.fields.removeByName('prazos_etapas')
    obras.updateRule =
      "@request.auth.id != '' && (autor_id = @request.auth.id || autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
    app.save(obras)

    const pedidos = app.findCollectionByNameOrId('pedidos')
    pedidos.createRule = "@request.auth.role = 'admin'"
    app.save(pedidos)

    try {
      app.delete(app.findCollectionByNameOrId('recados'))
    } catch (_) {}
  },
)
