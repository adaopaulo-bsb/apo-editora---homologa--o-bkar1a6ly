// Também protege instalações em que a 0035 já foi aplicada. Sem exclusões.
migrate(
  (app) => {
    const staff =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'editor')"
    const create = '(' + staff + ') && @request.auth.verified = true'
    const plans = app.findCollectionByNameOrId('apo_audio_roteiros')
    const editions = app.findCollectionByNameOrId('apo_audio_entregas')
    plans.createRule = create
    editions.createRule = create
    // Opcional no schema para registros legados; obrigatório em novas requisições pelo hook.
    if (!editions.fields.getByName('chave_envio'))
      editions.fields.add(new TextField({ name: 'chave_envio', max: 36 }))
    // O schema legado do Skip não contém os dois índices da PR 58.
    // Se houver duplicatas legadas, o save falha; nunca apagar registros para migrar.
    plans.addIndex('idx_apo_audio_roteiro_unico', true, 'obra, fingerprint', '')
    editions.addIndex('idx_apo_audio_entrega_obra', false, 'obra, created', '')
    editions.addIndex('idx_apo_audio_envio_unico', true, 'obra, chave_envio', "chave_envio != ''")
    app.save(plans)
    app.save(editions)
  },
  () => {
    throw new Error('Rollback de segurança bloqueado; preserve o acervo.')
  },
)
