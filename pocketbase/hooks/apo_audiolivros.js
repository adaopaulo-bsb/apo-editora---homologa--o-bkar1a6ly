// Nenhuma chamada externa. Roteiros e entregas são imutáveis via CRUD.
onRecordCreateRequest(function (e) {
  // Planejador no escopo da callback: independe de require, __hooks e da
  // resolução de módulos do Skip Cloud. É a única implementação do roteiro.
  // Planejamento puro, sem rede. Original fica intacto; apenas espaço externo
  // é omitido na requisição narrada, como no laboratório 1.2.1.
  const MAX = 3000
  const BUDGET = 7000
  const length = (s) => Array.from(s).length
  function buildPlan(source, tags) {
    if (typeof source !== 'string' || !source.trim() || length(source) > 7000)
      throw new Error('Informe até 7.000 caracteres de texto original.')
    if (typeof tags !== 'string' || length(tags) > 6000)
      throw new Error('Direção artística inválida.')
    // Preserva inclusive separadores e espaços na reconstrução.
    const pieces = source.split(/((?:\r?\n)[ \t]*(?:\r?\n)(?:[ \t]*\r?\n)*)/)
    const blocks = pieces.filter((_, i) => i % 2 === 0).filter((s) => s.trim())
    const tagsByBlock = tags === '' ? [] : tags.split(/\r?\n/)
    if (tagsByBlock.length > blocks.length)
      throw new Error('Use no máximo uma linha de tags por bloco; linhas vazias são permitidas.')
    // Não aceitar texto narrável fora das tags nesta camada.
    const items = blocks.map((raw, i) => {
      const direction = (tagsByBlock[i] || '').trim()
      if (direction && !/^(?:\[[^\[\]\r\n]{1,200}\][ \t]*)+$/.test(direction))
        throw new Error('Use somente Audio Tags entre colchetes na linha ' + (i + 1) + '.')
      const plain = raw.trim()
      // Colchetes já presentes na obra exigem revisão manual para não serem confundidos com tags.
      if (/\[[^\]]*\]/.test(plain))
        throw new Error('O original contém colchetes. Revise o trecho antes de usar Audio Tags.')
      const text = direction ? direction + '\n' + plain : plain
      const previous_text = i ? blocks[i - 1].trim() : ''
      const next_text = i + 1 < blocks.length ? blocks[i + 1].trim() : ''
      if ([text, previous_text, next_text].some((s) => length(s) > MAX))
        throw new Error(
          'Bloco ' + (i + 1) + ' excede 3.000 caracteres. Separe em unidades menores.',
        )
      return {
        id: String(i + 1),
        text,
        previous_text,
        next_text,
        original: plain,
        tags: direction,
        reserve: length(text) + length(previous_text) + length(next_text),
      }
    })
    const reserve = items.reduce((n, i) => n + i.reserve, 0)
    if (!items.length || reserve > BUDGET)
      throw new Error('Reserva acima de 7.000 créditos. Divida o roteiro em lotes menores.')
    return {
      version: 'apo-audiolivros-1',
      model: 'eleven_v4',
      language: 'pt',
      stability: 0.5,
      similarity: 0.75,
      seed: 20261209,
      source,
      pieces,
      items,
      reserve,
      simulation: true,
    }
  }
  const role = e.auth ? e.auth.getString('role') : ''
  if (!e.auth || !e.auth.getBool('verified') || (role !== 'editor' && role !== 'admin'))
    throw new ForbiddenError('Área editorial.')
  if (!e.record.getBool('direitos_confirmados'))
    throw new BadRequestError('Confirme a autorização de uso da obra e da voz.')
  let plano
  try {
    plano = buildPlan(e.record.getString('texto_original'), e.record.getString('tags'))
  } catch (err) {
    throw new BadRequestError(String(err.message || 'Roteiro inválido.'))
  }
  e.record.set('editor', e.auth.id)
  e.record.set('roteiro_json', JSON.stringify(plano))
  e.record.set('reserva', plano.reserve)
  e.record.set('fingerprint', $security.sha256(JSON.stringify(plano)))
  e.next()
}, 'apo_audio_roteiros')

onRecordCreateRequest(function (e) {
  const role = e.auth ? e.auth.getString('role') : ''
  if (!e.auth || !e.auth.getBool('verified') || (role !== 'editor' && role !== 'admin'))
    throw new ForbiddenError('Área editorial.')
  if (!e.record.getBool('direitos_confirmados') || !e.record.getBool('revisao_confirmada'))
    throw new BadRequestError('Confirme os direitos e a revisão artística e textual.')
  const envio = e.record.getString('chave_envio')
  if (!/^[a-f0-9-]{36}$/.test(envio)) throw new BadRequestError('Identificador de envio inválido.')
  const planoId = e.record.getString('roteiro')
  if (planoId) {
    const plano = e.app.findRecordById('apo_audio_roteiros', planoId)
    if (plano.getString('obra') !== e.record.getString('obra'))
      throw new BadRequestError('O roteiro deve pertencer à mesma obra.')
  }
  e.record.set('editor', e.auth.id)
  e.record.set('status', 'aguardando_autor')
  e.record.set('comentario_autor', '')
  e.record.set('respondida_em', '')
  e.next()
}, 'apo_audio_entregas')

routerAdd('POST', '/backend/v1/audiolivros/{id}/responder', function (e) {
  if (!e.auth || !e.auth.id) return e.json(401, { message: 'Entre na sua conta.' })
  const dados = e.requestInfo().body || {}
  const decisao = dados.decisao
  const comentario = typeof dados.comentario === 'string' ? dados.comentario.trim() : ''
  if (
    (decisao !== 'aprovar' && decisao !== 'ajustes') ||
    comentario.length > 4000 ||
    (decisao === 'ajustes' && !comentario)
  )
    return e.json(400, {
      message: 'Informe a decisão e, para ajustes, o comentário (até 4.000 caracteres).',
    })
  const id = e.request.pathValue('id')
  let code = 200
  let message = 'Resposta registrada.'
  e.app.runInTransaction(function (tx) {
    let entrega, obra
    try {
      entrega = tx.findRecordById('apo_audio_entregas', id)
      obra = tx.findRecordById('obras', entrega.getString('obra'))
    } catch (_) {
      code = 404
      message = 'Entrega não encontrada.'
      return
    }
    let autor = obra.getString('autor_id')
    if (!autor) {
      try {
        autor = tx.findRecordById('autores', obra.getString('autor')).getString('usuario')
      } catch (_) {}
    }
    if (!autor || autor !== e.auth.id) {
      code = 404
      message = 'Entrega não encontrada.'
      return
    }
    if (entrega.getString('status') !== 'aguardando_autor') {
      code = 409
      message = 'Esta versão já foi respondida.'
      return
    }
    entrega.set('status', decisao === 'aprovar' ? 'aprovada' : 'ajustes_pedidos')
    entrega.set('comentario_autor', comentario)
    entrega.set('respondida_em', new Date().toISOString())
    tx.save(entrega)
  })
  return e.json(code, { message })
})

// Depois de persistir a versão: aviso interno sem manuscrito, título ou áudio.
// E-mail só com configuração explícita, e nunca no ambiente de teste.
onRecordAfterCreateSuccess(function (e) {
  try {
    if (e.record.getString('status') === 'aguardando_autor') {
      const obra = e.app.findRecordById('obras', e.record.getString('obra'))
      let autor = obra.getString('autor_id')
      if (!autor && obra.getString('autor')) {
        autor = e.app.findRecordById('autores', obra.getString('autor')).getString('usuario')
      }
      if (autor) {
        const noticia = new Record(e.app.findCollectionByNameOrId('notificacoes'))
        noticia.set('destinatario', autor)
        noticia.set('titulo', 'Nova versão de audiolivro')
        noticia.set('conteudo', 'Uma versão de áudio aguarda sua avaliação em Minha área.')
        e.app.save(noticia)
        // Exclusivamente homologação: nenhum e-mail, mesmo com segredos herdados.
      }
    }
  } catch (_) {
    console.log('APO_AUDIO aviso pós-gravação falhou; conferir notificações.')
  }
  e.next()
}, 'apo_audio_entregas')
