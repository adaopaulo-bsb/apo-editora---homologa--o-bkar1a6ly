// Todas as funções vivem dentro da callback para compatibilidade com Skip JSVM.
routerAdd('POST', '/backend/v1/orcamentos/{id}/acao', function (e) {
  const d = e.requestInfo().body || {}
  const id = e.request.pathValue('id')
  const role = e.auth ? e.auth.getString('role') : ''
  const editor = role === 'admin' || role === 'editor'
  if (!e.auth || !e.auth.getBool('verified') || (!editor && role !== 'autor'))
    return e.json(403, { message: 'Entre com uma conta verificada.' })
  const MAX = 1000000000
  const unidades = ['fixo', 'lauda', 'lauda_1800', 'pagina', 'exemplar']
  const pareceres = ['parecer_ate_60k', 'parecer_60k_120k', 'parecer_acima_120k']
  const preparos = ['preparacao_nivel_1', 'preparacao_nivel_2', 'preparacao_nivel_3']
  const extras = [
    'diagramacao',
    'capa',
    'isbn_ficha',
    'impressao',
    'posicionamento_lancamento',
    'ilustracao',
    'ebook_epub',
    'audiolivro',
  ]
  const inteiro = (v, min, max) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max
  const autorDaObra = (app, obra) => {
    let a = obra.getString('autor_id')
    if (!a && obra.getString('autor'))
      a = app.findRecordById('autores', obra.getString('autor')).getString('usuario')
    return a
  }
  const listar = (app, col, filtro, ordem, limite, params) =>
    app.findRecordsByFilter(col, filtro, ordem, limite, 0, params)
  const vigente = (app, col, codigo) =>
    listar(
      app,
      col,
      "servico_codigo = {:codigo} && ativo = true && vigente_de <= {:agora} && (vigente_ate = '' || vigente_ate >= {:agora})",
      '-vigente_de',
      1,
      { codigo, agora: new Date().toISOString().replace('T', ' ') },
    )[0]
  function catalogo(app) {
    return listar(app, 'servicos', 'ativo = true', 'camada,nome', 100, {})
      .map((s) => {
        const codigo = s.getString('codigo'),
          unidade = s.getString('unidade')
        const p = vigente(app, 'tabela_precos', codigo),
          z = vigente(app, 'tabela_prazos', codigo)
        const min = p ? p.getInt('preco_min_centavos') : 0,
          max = p ? p.getInt('preco_max_centavos') : 0
        const prazoMin = z ? z.getInt('prazo_min_dias_uteis') : 0,
          prazoMax = z ? z.getInt('prazo_max_dias_uteis') : 0
        const cotacao =
          !p ||
          !unidades.includes(unidade) ||
          p.getString('unidade') !== unidade ||
          !inteiro(min, 1, MAX) ||
          !inteiro(max, min, MAX)
        return {
          id: s.id,
          codigo,
          nome: s.getString('nome'),
          unidade,
          cotacao,
          min: cotacao ? null : min,
          max: cotacao ? null : max,
          prazoMin,
          prazoMax,
        }
      })
      .filter((s) => pareceres.concat(preparos, extras).includes(s.codigo))
  }
  function dadosObra(app, obra) {
    const arquivo = listar(
      app,
      'arquivos',
      "obra = {:id} && tipo = 'manuscrito'",
      '-created,-id',
      1,
      { id: obra.id },
    )[0]
    let ultimo = arquivo
      ? listar(app, 'metricas_obra', 'obra_id = {:id} && arquivo_id = {:arquivo}', '-updated', 1, {
          id: obra.id,
          arquivo: arquivo.id,
        })[0]
      : null
    // Obras antigas: extrai somente o arquivo atual quando não há medida registrada.
    // Sem IA, sem rede e sem guardar o texto. Falha explícita, nunca assume 60 mil.
    if (arquivo && (!ultimo || !ultimo.getInt('caracteres_com_espacos'))) {
      try {
        const nome = arquivo.getString('arquivo')
        let texto = ''
        if (/\.txt$/i.test(nome)) {
          // TXT: leitura integral, independente do conversor Skip.
          let fsys, reader
          try {
            fsys = app.newFilesystem()
            const chave = arquivo.baseFilesPath() + '/' + nome
            reader =
              typeof fsys.getReader === 'function' ? fsys.getReader(chave) : fsys.getFile(chave)
            texto = toString(reader)
          } finally {
            try {
              if (reader) reader.close()
            } finally {
              if (fsys) fsys.close()
            }
          }
        } else if (nome) {
          const conv = $documents.toMarkdown({ record: arquivo, field: 'arquivo' })
          texto = typeof conv === 'string' ? conv : String((conv && conv.markdown) || '')
        }
        texto = String(texto).replace(/^\uFEFF/, '')
        const palavras = texto.split(/\s+/).filter((w) => /[a-zA-Z0-9\u0080-\uffff]/.test(w)).length
        if (texto.trim() && palavras) {
          ultimo = ultimo || new Record(app.findCollectionByNameOrId('metricas_obra'))
          ultimo.set('obra_id', obra.id)
          ultimo.set('arquivo_id', arquivo.id)
          ultimo.set('palavras', palavras)
          ultimo.set('caracteres_com_espacos', texto.length)
          ultimo.set('laudas', Math.ceil(texto.length / 1800))
          app.save(ultimo)
        }
      } catch (_) {
        ultimo = null
      }
    }
    const medicaoAutomatica = !!(
      ultimo &&
      ultimo.getInt('caracteres_com_espacos') > 0 &&
      ultimo.getInt('palavras') > 0
    )
    const palavras = medicaoAutomatica ? ultimo.getInt('palavras') : 0
    const caracteres = medicaoAutomatica ? ultimo.getInt('caracteres_com_espacos') : 0
    const paginas = medicaoAutomatica ? ultimo.getInt('paginas_estimadas') : 0
    const rx = listar(app, 'raio_x', 'obra = {:id}', '-created', 1, { id: obra.id })[0]
    const nota = rx ? rx.getInt('nota_prontidao') / 10 : null
    const contratados = listar(
      app,
      'pedidos',
      'obra = {:id} && estado != "cancelado"',
      '-created',
      200,
      { id: obra.id },
    ).map((p) => {
      try {
        return app.findRecordById('servicos', p.getString('servico')).getString('codigo')
      } catch (_) {
        return ''
      }
    })
    return {
      palavras,
      caracteres,
      paginas,
      medicaoAutomatica,
      arquivo: arquivo ? arquivo.id : '',
      nota,
      raioX: rx ? rx.id : '',
      contratados,
      nivelSugerido: nota === null ? 0 : nota <= 5 ? 3 : nota <= 7 ? 2 : nota < 10 ? 1 : 0,
    }
  }
  // Motor puro: nada de preço enviado pelo navegador. Quantidades explicitamente
  // informadas/confirmadas, 1.800 caracteres por lauda, arredondamento para cima.
  function calcular(input, cat, contexto) {
    if (!contexto.raioX) throw new Error('Aguarde o Raio-X antes de solicitar orçamento.')
    if (
      !Array.isArray(input.servicos) ||
      input.servicos.length > 12 ||
      input.servicos.some(
        (c) => typeof c !== 'string' || !extras.concat(preparos, ['parecer']).includes(c),
      ) ||
      new Set(input.servicos).size !== input.servicos.length ||
      !input.servicos.length
    )
      throw new Error('Selecione serviços válidos.')
    let palavras = contexto.medicaoAutomatica ? contexto.palavras : input.palavras,
      caracteres = contexto.medicaoAutomatica ? contexto.caracteres : input.caracteres,
      paginas = input.paginas,
      exemplares = input.exemplares
    if (
      !inteiro(palavras, 0, 5000000) ||
      !inteiro(caracteres, 0, 30000000) ||
      !inteiro(paginas, 0, 100000) ||
      !inteiro(exemplares, 0, 100000)
    )
      throw new Error('Informe quantidades inteiras dentro dos limites.')
    let codigos = input.servicos.slice()
    const jaParecer = contexto.contratados.some((c) => pareceres.includes(c))
    if (codigos.includes('parecer')) {
      if (!palavras)
        throw new Error('Informe a quantidade de palavras do manuscrito completo para o parecer.')
      if (jaParecer) throw new Error('Já existe um parecer registrado. Não solicite novamente.')
      codigos = codigos.map((c) =>
        c === 'parecer'
          ? palavras <= 60000
            ? pareceres[0]
            : palavras <= 120000
              ? pareceres[1]
              : pareceres[2]
          : c,
      )
    }
    if (codigos.filter((c) => preparos.includes(c)).length > 1)
      throw new Error('Escolha apenas um nível de preparação.')
    if (codigos.some((c) => contexto.contratados.includes(c)))
      throw new Error('Há serviço já registrado para esta obra. Solicite ajuste à equipe.')
    if (
      codigos.some((c) => preparos.includes(c)) &&
      contexto.contratados.some((c) => preparos.includes(c))
    )
      throw new Error(
        'Já existe preparação registrada. A equipe precisa avaliar uma mudança de nível.',
      )
    const laudas = Math.ceil(caracteres / 1800)
    const itens = codigos.map((c) => {
      const s = cat.find((x) => x.codigo === c)
      if (!s) throw new Error('Serviço indisponível no catálogo.')
      const q =
        s.unidade === 'lauda' || s.unidade === 'lauda_1800'
          ? laudas
          : s.unidade === 'pagina'
            ? paginas
            : s.unidade === 'exemplar'
              ? exemplares
              : 1
      if (!q) throw new Error('Informe a quantidade para ' + s.nome + '.')
      const min = s.cotacao ? null : s.min * q,
        max = s.cotacao ? null : s.max * q
      if ((min !== null && !inteiro(min, 1, MAX)) || (max !== null && !inteiro(max, 1, MAX)))
        throw new Error('Valor excede o limite de orçamento.')
      return { ...s, quantidade: q, subtotalMin: min, subtotalMax: max }
    })
    // Abatimento anunciado na tabela pública: preparação + miolo + capa +
    // ISBN/publicação no mesmo pacote. Impressão não participa do desconto.
    const completo =
      codigos.some((c) => preparos.includes(c)) &&
      ['diagramacao', 'capa', 'isbn_ficha'].every((c) => codigos.includes(c))
    const p = itens.find((s) => pareceres.includes(s.codigo))
    const abate = !!(completo && p && !p.cotacao)
    const somar = (key) => itens.reduce((n, s) => n + (s[key] || 0), 0)
    const minimo = somar('subtotalMin') - (abate ? p.subtotalMin : 0),
      maximo = somar('subtotalMax') - (abate ? p.subtotalMax : 0)
    if (!inteiro(minimo, 0, MAX) || !inteiro(maximo, minimo, MAX))
      throw new Error('Total fora do limite.')
    return {
      palavras,
      caracteres,
      laudas,
      paginas,
      exemplares,
      medicaoAutomatica: !!contexto.medicaoAutomatica,
      arquivo: contexto.arquivo || '',
      itens,
      abate,
      minimo,
      maximo,
      pendentes: itens.filter((s) => s.cotacao).length,
    }
  }
  function notificar(app, destinatario, titulo, conteudo) {
    const n = new Record(app.findCollectionByNameOrId('notificacoes'))
    n.set('destinatario', destinatario)
    n.set('titulo', titulo)
    n.set('conteudo', conteudo)
    app.save(n)
  }
  // Apenas avisos internos: nenhum e-mail, IA, pagamento ou cobrança na homologação.
  function avisarEquipe(app, titulo) {
    const pessoas = listar(
      app,
      'users',
      "(role = 'editor' || role = 'admin') && verified = true",
      '',
      100,
      {},
    )
    pessoas.forEach((p) =>
      notificar(app, p.id, titulo, 'Confira a seção Orçamentos na área editorial.'),
    )
  }
  let erroPublico = null
  function falha(message, code = 400) {
    erroPublico = { message, code }
    throw new Error(message)
  }
  let resposta
  try {
    e.app.runInTransaction((tx) => {
      let obra, autor
      try {
        obra = tx.findRecordById('obras', id)
        autor = autorDaObra(tx, obra)
      } catch (_) {
        falha('Obra não encontrada.', 404)
      }
      if (!autor || obra.getBool('exclusao_logica') || (!editor && autor !== e.auth.id))
        falha('Obra não encontrada.', 404)
      if (d.acao === 'contexto') {
        resposta = { contexto: dadosObra(tx, obra), catalogo: catalogo(tx) }
        return
      }
      if (d.acao === 'simular' || d.acao === 'solicitar') {
        if (editor) falha('A solicitação deve partir da conta do autor.', 403)
        const ctx = dadosObra(tx, obra)
        let plano
        try {
          plano = calcular(d, catalogo(tx), ctx)
        } catch (err) {
          falha(String(err.message))
        }
        if (d.acao === 'simular') {
          resposta = { plano }
          return
        }
        const abertos = listar(
          tx,
          'apo_orcamentos',
          "obra = {:id} && (estado = 'solicitado' || estado = 'validado' || estado = 'ajustes')",
          '',
          1,
          { id },
        )
        if (abertos.length) falha('Já existe uma proposta em análise. Atualize o histórico.', 409)
        const q = new Record(tx.findCollectionByNameOrId('apo_orcamentos'))
        q.set('obra', id)
        q.set('autor', autor)
        q.set('chave_aberta', id)
        q.set('estado', 'solicitado')
        q.set('revisao', 1)
        q.set('estimativa', JSON.stringify(plano))
        tx.save(q)
        avisarEquipe(tx, 'Novo orçamento solicitado')
        resposta = { message: 'Solicitação registrada. Aguarde a validação da equipe.', id: q.id }
        return
      }
      let q
      try {
        q = tx.findRecordById('apo_orcamentos', String(d.orcamento || ''))
      } catch (_) {
        falha('Proposta não encontrada.', 404)
      }
      if (q.getString('obra') !== id || q.getString('autor') !== autor)
        falha('Proposta não encontrada.', 404)
      if (q.getInt('revisao') !== d.revisao) falha('A proposta mudou. Atualize a página.', 409)
      const status = q.getString('estado')
      const observacao = typeof d.comentario === 'string' ? d.comentario.trim() : ''
      if (observacao.length > 4000) falha('Comentário muito longo.')
      if (d.acao === 'validar') {
        if (!editor) falha('Apenas a equipe pode validar.', 403)
        if (!['solicitado', 'ajustes', 'validado'].includes(status))
          falha('Proposta já encerrada.', 409)
        const plano = JSON.parse(q.getString('estimativa'))
        if (plano.arquivo && plano.arquivo !== dadosObra(tx, obra).arquivo)
          falha('O manuscrito mudou. Recuse a proposta e solicite uma nova estimativa.', 409)
        if (!Array.isArray(d.itens) || d.itens.length !== plano.itens.length)
          falha('Valide todos os itens.')
        if (d.confirmado !== true)
          falha('Confirme a conferência das quantidades, escopo, valores e prazos.')
        const itens = plano.itens.map((s, i) => {
          const v = d.itens[i]
          if (
            !v ||
            v.codigo !== s.codigo ||
            !inteiro(v.valor, 1, MAX) ||
            !inteiro(v.prazo, 1, 3650) ||
            !inteiro(v.quantidade, 1, 100000) ||
            (['fixo', 'obra', 'pacote'].includes(s.unidade) && v.quantidade !== 1)
          )
            falha('Informe valor total positivo e prazo de cada serviço.')
          return { ...s, quantidade: v.quantidade, valor: v.valor, prazo: v.prazo }
        })
        const p = itens.find((s) => pareceres.includes(s.codigo))
        const abatimento = plano.abate && p ? p.valor : 0
        const total = itens.reduce((n, s) => n + s.valor, 0) - abatimento
        if (!inteiro(total, 1, MAX)) falha('Total inválido.')
        // Se o parecer já foi pago fora do sistema, o crédito deve ser
        // analisado separadamente; nunca aplicar desconto duas vezes.
        let validadeDias = 15
        try {
          const v = listar(
            tx,
            'parametros_orcamento',
            "chave = 'validade_orcamento_dias'",
            '',
            1,
            {},
          )[0]
          const n = v ? Number(v.getString('valor')) : 0
          if (inteiro(n, 1, 90)) validadeDias = n
        } catch (_) {}
        const validade = new Date(Date.now() + validadeDias * 86400000).toISOString()
        q.set('editor', e.auth.id)
        q.set('estado', 'validado')
        q.set('proposta', JSON.stringify({ itens, total, abatimento, observacao }))
        q.set('validade', validade)
        q.set('revisao', q.getInt('revisao') + 1)
        q.set('comentario', '')
        tx.save(q)
        notificar(
          tx,
          autor,
          'Orçamento validado',
          'Sua proposta editorial está disponível em Minha área.',
        )
        const mail = new Record(tx.findCollectionByNameOrId('apo_emails_hml'))
        mail.set('obra', id)
        mail.set('destinatario', autor)
        mail.set('evento', 'orcamento_validado')
        mail.set('assunto', '[HOMOLOGAÇÃO] Seu orçamento editorial está pronto')
        mail.set(
          'corpo',
          'Sua proposta foi conferida pela equipe. Consulte Minha área para revisar, aceitar ou solicitar ajustes.',
        )
        mail.set('caminho', '/minha-area/obra/' + id + '#orcamento-comercial')
        mail.set('chave', 'orcamento:' + q.id + ':' + q.getInt('revisao'))
        tx.save(mail)
        resposta = { message: 'Proposta disponibilizada ao autor.' }
        return
      }
      if (editor) falha('A resposta deve partir da conta do autor.', 403)
      if (!['aceitar', 'ajustes', 'recusar'].includes(d.acao)) falha('Ação inválida.')
      if (status !== 'validado') falha('A proposta não está aguardando resposta.', 409)
      if (d.acao === 'aceitar') {
        if (d.confirmado !== true) falha('Confirme o aceite da proposta.')
        const validade = Date.parse(q.getString('validade').replace(' ', 'T'))
        if (!Number.isFinite(validade) || validade < Date.now())
          falha('Proposta vencida. Solicite atualização.', 409)
        const proposta = JSON.parse(q.getString('proposta'))
        const contextoAtual = dadosObra(tx, obra)
        const estimativa = JSON.parse(q.getString('estimativa'))
        if (estimativa.arquivo && estimativa.arquivo !== contextoAtual.arquivo)
          falha('O manuscrito mudou. Solicite ajustes.', 409)
        const existentes = contextoAtual.contratados
        if (
          proposta.itens.some(
            (s) =>
              existentes.includes(s.codigo) ||
              (pareceres.includes(s.codigo) && existentes.some((c) => pareceres.includes(c))) ||
              (preparos.includes(s.codigo) && existentes.some((c) => preparos.includes(c))),
          )
        )
          falha('Há serviços já registrados. Solicite ajustes à equipe.', 409)
        proposta.itens.forEach((s) => {
          const serv = tx.findRecordById('servicos', s.id)
          if (!serv.getBool('ativo') || serv.getString('codigo') !== s.codigo)
            falha('Catálogo alterado. Solicite nova proposta.', 409)
          const desconto = pareceres.includes(s.codigo) ? proposta.abatimento : 0
          const p = new Record(tx.findCollectionByNameOrId('pedidos'))
          p.set('obra', id)
          p.set('servico', s.id)
          p.set('estado', 'aprovado')
          p.set('status', 'aceito')
          p.set('preco_centavos', s.valor - desconto)
          p.set('total_firme_centavos', s.valor - desconto)
          p.set('abatimento_parecer_centavos', desconto)
          p.set('prazo_dias_uteis', s.prazo)
          p.set('validade_ate', q.getString('validade'))
          tx.save(p)
          const item = new Record(tx.findCollectionByNameOrId('pedido_itens'))
          item.set('pedido_id', p.id)
          item.set('servico_codigo', s.codigo)
          item.set('quantidade', s.quantidade)
          item.set('preco_unitario_centavos', Math.round(s.valor / s.quantidade))
          item.set('subtotal_centavos', s.valor - desconto)
          item.set('prazo_min_dias_uteis', s.prazo)
          item.set('prazo_max_dias_uteis', s.prazo)
          tx.save(item)
        })
      }
      if (d.acao === 'ajustes' && !observacao) falha('Descreva os ajustes desejados.')
      if (d.acao !== 'ajustes') q.set('chave_aberta', '')
      q.set(
        'estado',
        d.acao === 'aceitar' ? 'aceito' : d.acao === 'ajustes' ? 'ajustes' : 'recusado',
      )
      q.set('comentario', observacao)
      q.set('respondida_em', new Date().toISOString())
      q.set('revisao', q.getInt('revisao') + 1)
      tx.save(q)
      avisarEquipe(
        tx,
        d.acao === 'aceitar'
          ? 'Proposta aceita pelo autor'
          : d.acao === 'ajustes'
            ? 'Autor pediu ajustes no orçamento'
            : 'Proposta recusada pelo autor',
      )
      resposta = { message: 'Resposta registrada. Não houve cobrança automática.' }
    })
    return e.json(200, resposta)
  } catch (err) {
    if (erroPublico) return e.json(erroPublico.code, { message: erroPublico.message })
    console.log('APO_ORCAMENTOS falha na operação; transação revertida.')
    return e.json(500, {
      message: 'Não foi possível concluir o orçamento. Nenhuma operação parcial foi confirmada.',
    })
  }
})
