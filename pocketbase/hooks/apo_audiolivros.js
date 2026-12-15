// pocketbase/hooks/apo_audiolivros.js
//
// APO Audiolivros (PR 57). Sem chamada externa: o roteiro é planejado
// localmente (lib/apo_audio.js, simulation: true sempre) e NENHUMA chamada à
// ElevenLabs acontece neste hook.
//   - onRecordCreateRequest em apo_audio_roteiros: só editor/admin, valida o
//     texto e grava roteiro_json/reserva/fingerprint (com e.next());
//   - onRecordCreateRequest em apo_audio_entregas: só editor/admin, grava
//     status=aguardando_autor (com e.next());
//   - POST /backend/v1/audiolivros/{id}/responder: só o AUTOR da obra, quando
//     status=aguardando_autor. { decisao: "aprovar" | "ajustes", comentario? }.
//
// Aviso ao AUTOR (notificação + e-mail curto, SEM conteúdo privado) fica no
// hook avisos_autor.js, que atende também 'apo_audio_entregas'.
//
// IMPORTANTE (Skip Cloud): callbacks do JSVM executam em outra VM — require
// aponta para __hooks; toda função auxiliar é declarada DENTRO do callback.
onRecordCreateRequest(function (e) {
  const role = e.auth ? e.auth.getString('role') : ''
  if (role !== 'editor' && role !== 'admin') throw new ForbiddenError('Área editorial.')
  if (!e.record.getBool('direitos_confirmados'))
    throw new BadRequestError('Confirme a autorização de uso da obra e da voz.')
  let plano
  try {
    plano = require(__hooks + '/lib/apo_audio.js').buildPlan(
      e.record.getString('texto_original'),
      e.record.getString('tags'),
    )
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
  if (role !== 'editor' && role !== 'admin') throw new ForbiddenError('Área editorial.')
  if (!e.record.getBool('direitos_confirmados') || !e.record.getBool('revisao_confirmada'))
    throw new BadRequestError('Confirme os direitos e a revisão artística e textual.')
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

routerAdd(
  'POST',
  '/backend/v1/audiolivros/{id}/responder',
  function (e) {
    function erroPadronizado(status, codigo, mensagem) {
      return e.json(status, {
        erro: { codigo: codigo, mensagem: mensagem, status: status },
      })
    }
    function logAcao(app, usuarioId, acao, resultado, detalhe) {
      // Logs/auditoria só com ids e decisões — NUNCA o comentário do autor.
      try {
        var record = new Record(app.findCollectionByNameOrId('auditoria'))
        if (usuarioId) record.set('usuario', usuarioId)
        record.set('acao', String(acao).slice(0, 100))
        record.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        record.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(record)
      } catch (err) {
        console.log(
          'APO_AUDIO_LOG_FALHA ' + String(err && err.message ? err.message : err).slice(0, 200),
        )
      }
    }

    var auth = e.auth
    if (!auth || !auth.id) {
      return erroPadronizado(
        401,
        'acesso_negado',
        'Você precisa estar autenticado para fazer isso.',
      )
    }

    var entregaId = e.request.pathValue('id')
    if (!entregaId) {
      return erroPadronizado(400, 'entrega_ausente', 'Entrega não informada.')
    }

    var entrega = null
    try {
      entrega = e.app.findRecordById('apo_audio_entregas', entregaId)
    } catch (_) {}
    if (!entrega) {
      return erroPadronizado(404, 'entrega_nao_encontrada', 'Entrega não encontrada.')
    }

    var obraId = ''
    try {
      obraId = entrega.getString('obra')
    } catch (_) {}
    if (!obraId) {
      return erroPadronizado(400, 'entrega_sem_obra', 'A entrega não está vinculada a uma obra.')
    }

    var obra = null
    try {
      obra = e.app.findRecordById('obras', obraId)
    } catch (_) {}
    if (!obra) {
      return erroPadronizado(404, 'obra_nao_encontrada', 'Obra da entrega não encontrada.')
    }

    // Autor da obra: obras.autor_id; reserva obras.autor (autores.usuario).
    var autorUserId = obra.getString('autor_id') || ''
    if (!autorUserId) {
      try {
        var perfil = e.app.findRecordById('autores', obra.getString('autor'))
        autorUserId = perfil.getString('usuario') || ''
      } catch (_) {}
    }
    if (!autorUserId || autorUserId !== auth.id) {
      logAcao(
        e.app,
        auth.id,
        'apo_audio_responder',
        'erro',
        'entrega=' + entregaId + ' motivo=nao_e_o_autor',
      )
      // 404 (não 403) para não revelar a existência de entregas de terceiros.
      return erroPadronizado(404, 'entrega_nao_encontrada', 'Entrega não encontrada.')
    }

    var statusAtual = ''
    try {
      statusAtual = entrega.getString('status') || ''
    } catch (_) {}
    if (statusAtual !== 'aguardando_autor') {
      logAcao(
        e.app,
        auth.id,
        'apo_audio_responder',
        'erro',
        'entrega=' + entregaId + ' motivo=status_' + (statusAtual || 'vazio'),
      )
      return erroPadronizado(
        409,
        'status_invalido',
        'Esta entrega não está aguardando a resposta do autor.',
      )
    }

    var dados = {}
    try {
      dados = e.requestInfo().body || {}
    } catch (_) {
      dados = {}
    }
    if (typeof dados === 'string') {
      try {
        dados = JSON.parse(dados)
      } catch (_) {
        dados = {}
      }
    }

    var decisao = String(dados.decisao || '').toLowerCase()
    if (decisao !== 'aprovar' && decisao !== 'ajustes') {
      return erroPadronizado(400, 'decisao_invalida', 'Escolha aprovar ou pedir ajustes.')
    }

    var comentario = typeof dados.comentario === 'string' ? dados.comentario.trim() : ''
    if (decisao === 'ajustes' && !comentario) {
      return erroPadronizado(
        400,
        'comentario_obrigatorio',
        'Para pedir ajustes, escreva um comentário explicando o que precisa mudar.',
      )
    }
    if (comentario.length > 4000) {
      return erroPadronizado(400, 'comentario_longo', 'O comentário pode ter até 4000 caracteres.')
    }

    try {
      entrega.set('status', decisao === 'aprovar' ? 'aprovada' : 'ajustes_pedidos')
      entrega.set('comentario_autor', comentario)
      entrega.set('respondida_em', new Date().toISOString())
      e.app.save(entrega)
    } catch (errGravar) {
      return erroPadronizado(
        500,
        'gravacao_falhou',
        'Não foi possível gravar a resposta. Tente de novo.',
      )
    }

    logAcao(
      e.app,
      auth.id,
      'apo_audio_respondida',
      'ok',
      'entrega=' + entregaId + ' obra=' + obraId + ' decisao=' + decisao,
    )

    // Notificação dos EDITORES (sem e-mail, sem conteúdo privado).
    try {
      var editores = e.app.findRecordsByFilter(
        'users',
        "role = 'editor' || role = 'admin'",
        '',
        50,
        0,
      )
      for (var i = 0; i < editores.length; i++) {
        try {
          var not = new Record(e.app.findCollectionByNameOrId('notificacoes'))
          not.set('destinatario', editores[i].id)
          not.set(
            'titulo',
            decisao === 'aprovar' ? 'O autor aprovou o áudio' : 'O autor pediu ajustes no áudio',
          )
          not.set(
            'conteudo',
            decisao === 'aprovar'
              ? 'O autor APROVOU a entrega de áudio em Minha área.'
              : 'O autor PEDIU AJUSTES na entrega de áudio em Minha área.',
          )
          e.app.save(not)
        } catch (_) {}
      }
    } catch (_) {}

    return e.json(200, {
      ok: true,
      entrega: entregaId,
      status: entrega.getString('status'),
      respondida_em: entrega.getString('respondida_em') || '',
    })
  },
  $requireAuth(),
)
