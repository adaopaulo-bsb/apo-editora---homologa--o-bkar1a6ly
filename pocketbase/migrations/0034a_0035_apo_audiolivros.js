// Novas coleções isoladas. Não altera obras, entregas nem banco do laboratório.
migrate(
  (app) => {
    // Homologação: os dois nomes históricos podem existir no histórico do Skip.
    // Se ambas as coleções já foram criadas, preservar IDs e registros.
    let plansExist = false,
      editionsExist = false
    try {
      plansExist = !!app.findCollectionByNameOrId('apo_audio_roteiros')
    } catch (_) {}
    try {
      editionsExist = !!app.findCollectionByNameOrId('apo_audio_entregas')
    } catch (_) {}
    if (plansExist && editionsExist) return
    if (plansExist || editionsExist)
      throw new Error('Schema APO parcial: interrompido sem exclusões.')
    const staff =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'editor')"
    const owner =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || (obra.autor_id = '' && obra.autor.usuario = @request.auth.id))"
    const read = '(' + staff + ') || (' + owner + ')'
    const obras = app.findCollectionByNameOrId('obras')
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const relation = (name, col, required) => ({
      name,
      type: 'relation',
      collectionId: col.id,
      maxSelect: 1,
      required,
      cascadeDelete: false,
    })
    const dates = () => [
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ]
    const plans = new Collection({
      name: 'apo_audio_roteiros',
      type: 'base',
      listRule: staff,
      viewRule: staff,
      createRule: staff + ' && @request.auth.verified = true',
      updateRule: null,
      deleteRule: null,
      fields: [
        relation('obra', obras, true),
        relation('editor', users, true),
        { name: 'titulo', type: 'text', required: true, max: 300 },
        { name: 'texto_original', type: 'text', required: true, max: 7000 },
        { name: 'tags', type: 'text', max: 6000 },
        { name: 'direitos_confirmados', type: 'bool', required: true },
        { name: 'roteiro_json', type: 'text', required: true, max: 150000 },
        { name: 'reserva', type: 'number', onlyInt: true, min: 1, max: 7000 },
        { name: 'fingerprint', type: 'text', required: true, max: 64 },
        ...dates(),
      ],
      indexes: [],
    })
    app.save(plans)
    const editions = new Collection({
      name: 'apo_audio_entregas',
      type: 'base',
      listRule: read,
      viewRule: read,
      createRule: staff + ' && @request.auth.verified = true',
      updateRule: null,
      deleteRule: null,
      fields: [
        relation('obra', obras, true),
        relation('roteiro', plans, false),
        relation('editor', users, true),
        { name: 'titulo', type: 'text', required: true, max: 300 },
        {
          name: 'arquivo',
          type: 'file',
          required: true,
          protected: true,
          maxSelect: 1,
          maxSize: 26214400,
          mimeTypes: ['audio/mpeg'],
        },
        { name: 'direitos_confirmados', type: 'bool', required: true },
        { name: 'revisao_confirmada', type: 'bool', required: true },
        {
          name: 'status',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['aguardando_autor', 'aprovada', 'ajustes_pedidos'],
        },
        { name: 'comentario_autor', type: 'text', max: 4000 },
        { name: 'respondida_em', type: 'date' },
        ...dates(),
      ],
      indexes: [],
    })
    app.save(editions)
  },
  (app) => {
    // Nunca remover acervo por rollback automático. Desabilitar a UI primeiro.
    throw new Error('Rollback destrutivo bloqueado. Preserve as coleções APO Audiolivros.')
  },
)
