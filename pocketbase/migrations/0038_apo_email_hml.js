// Somente homologação: caixa de saída fictícia. Nenhum SMTP ou envio externo.
migrate(
  (app) => {
    const obras = app.findCollectionByNameOrId('obras')
    const users = app.findCollectionByNameOrId('users')
    const equipe =
      "@request.auth.id != '' && @request.auth.verified = true && (@request.auth.role = 'editor' || @request.auth.role = 'admin')"
    const c = new Collection({
      name: 'apo_emails_hml',
      type: 'base',
      listRule: equipe,
      viewRule: equipe,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'obra', type: 'relation', collectionId: obras.id, maxSelect: 1, required: true },
        {
          name: 'destinatario',
          type: 'relation',
          collectionId: users.id,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'evento',
          type: 'select',
          values: ['raio_x_pronto', 'orcamento_validado'],
          maxSelect: 1,
          required: true,
        },
        { name: 'assunto', type: 'text', required: true, max: 200 },
        { name: 'corpo', type: 'text', required: true, max: 2000 },
        { name: 'caminho', type: 'text', required: true, max: 300 },
        { name: 'chave', type: 'text', required: true, max: 100 },
        { name: 'created', type: 'autodate', onCreate: true },
      ],
    })
    c.addIndex('idx_apo_email_chave', true, 'chave', '')
    app.save(c)
  },
  () => {
    throw new Error('Preserve a trilha de homologação.')
  },
)
