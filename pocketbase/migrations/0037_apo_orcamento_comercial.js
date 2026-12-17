// Aditiva. Nenhum pedido anterior é alterado. Valores públicos já divulgados
// são reconciliados apenas quando as tabelas ainda contêm a faixa antiga do seed.
migrate(
  (app) => {
    const obras = app.findCollectionByNameOrId('obras')
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const dono =
      "@request.auth.id != '' && (@request.auth.role = 'admin' || @request.auth.role = 'editor' || obra.autor_id = @request.auth.id || (obra.autor_id = '' && obra.autor.usuario = @request.auth.id))"
    const col = new Collection({
      name: 'apo_orcamentos',
      type: 'base',
      listRule: dono,
      viewRule: dono,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'obra', type: 'relation', collectionId: obras.id, maxSelect: 1, required: true },
        { name: 'autor', type: 'relation', collectionId: users.id, maxSelect: 1, required: true },
        { name: 'editor', type: 'relation', collectionId: users.id, maxSelect: 1 },
        { name: 'chave_aberta', type: 'text', max: 30 },
        {
          name: 'estado',
          type: 'select',
          values: ['solicitado', 'validado', 'ajustes', 'aceito', 'recusado'],
          maxSelect: 1,
          required: true,
        },
        { name: 'revisao', type: 'number', onlyInt: true, min: 1, required: true },
        { name: 'estimativa', type: 'text', max: 45000, required: true },
        { name: 'proposta', type: 'text', max: 45000 },
        { name: 'comentario', type: 'text', max: 4000 },
        { name: 'validade', type: 'date' },
        { name: 'respondida_em', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    col.addIndex('idx_apo_orcamento_aberto', true, 'chave_aberta', "chave_aberta != ''")
    app.save(col)
    const catalogo = app.findCollectionByNameOrId('servicos')
    const adicionais = [
      ['ilustracao', 'Ilustração', 3],
      ['ebook_epub', 'Conversão e preparação de e-book', 4],
      ['audiolivro', 'Produção de audiolivro', 4],
    ]
    adicionais.forEach(([codigo, nome, camada]) => {
      if (app.findRecordsByFilter('servicos', 'codigo = {:codigo}', '', 1, 0, { codigo }).length)
        return
      const s = new Record(catalogo)
      s.set('codigo', codigo)
      s.set('nome', nome)
      s.set('camada', camada)
      s.set('unidade', 'fixo')
      s.set('ativo', true)
      s.set('descricao', 'Sob cotação, conforme escopo e validação editorial.')
      app.save(s)
    })
    const ajustes = [
      ['preparacao_nivel_1', 900, 1600, 1200, 2200],
      ['preparacao_nivel_2', 1200, 2500, 1800, 3200],
      ['preparacao_nivel_3', 2500, 4000, 3000, 4800],
      ['isbn_ficha', 6000, 15000, 15000, 22000],
    ]
    const agora = new Date().toISOString().replace('T', ' ')
    ajustes.forEach(([codigo, antMin, antMax, min, max]) => {
      const linhas = app.findRecordsByFilter(
        'tabela_precos',
        "servico_codigo = {:codigo} && ativo = true && vigente_de <= {:agora} && (vigente_ate = '' || vigente_ate >= {:agora})",
        '-vigente_de',
        1,
        0,
        { codigo, agora },
      )
      if (!linhas.length) return
      const p = linhas[0]
      if (p.getInt('preco_min_centavos') === antMin && p.getInt('preco_max_centavos') === antMax) {
        p.set('preco_min_centavos', min)
        p.set('preco_max_centavos', max)
        app.save(p)
      }
    })
    // Preserva valor individual negociado e regras legadas. O novo fluxo só cria
    // pedidos depois do aceite do autor, dentro de uma transação.
  },
  () => {
    throw new Error('Rollback destrutivo bloqueado: preserve propostas e pedidos.')
  },
)
