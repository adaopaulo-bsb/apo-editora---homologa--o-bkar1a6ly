// pocketbase/hooks/entregas_responder.js
//
// Fase 6: rota POST /backend/v1/entregas/{id}/responder
//
// Só o AUTOR da obra, e só quando a entrega está em status
// "aguardando_autor". Corpo:
//   { decisao: "aprovar" | "ajustes", comentario?: string, anexo?: file }
//   - comentario é OBRIGATÓRIO quando decisao = "ajustes";
//   - anexo (opcional): pdf/doc/docx/jpg/png até 25 MB (mesma política do
//     campo anexo_autor da coleção entregas);
//   - aprovar grava status=aprovada, comentario_autor, anexo_autor,
//     respondida_em e aprovada_pelo_autor_em;
//   - ajustes grava status=ajustes_pedidos, comentario_autor, anexo_autor e
//     respondida_em (aprovada_pelo_autor_em fica vazio);
//   - registra em auditoria e cria notificação para os EDITORES.
//
// IMPORTANTE (Skip Cloud): callbacks do JSVM executam em outra VM — toda
// função auxiliar é declarada DENTRO do callback da rota.
//
// LOGS/AUDITORIA: só ids, decisões e contagens. PROIBIDO registrar o
// comentário do autor, o conteúdo do anexo ou o texto do recado.
//
routerAdd(
  'POST',
  '/backend/v1/entregas/{id}/responder',
  function (e) {
    // ------------------------- helpers dentro do callback (VM isolada) -----
    function novoRastreio() {
      try {
        return 'trc_' + $security.randomString(12).toLowerCase()
      } catch (_) {
        return 'trc_' + Date.now().toString(36)
      }
    }

    function erroPadronizado(status, codigo, mensagem, err) {
      var rastreio = novoRastreio()
      if (err) {
        console.log(
          JSON.stringify({
            nivel: 'erro',
            rastreio: rastreio,
            codigo: codigo,
            detalhe_tecnico: String(err && err.message ? err.message : err).slice(0, 500),
          }),
        )
      }
      return e.json(status, {
        erro: { codigo: codigo, mensagem: mensagem, rastreio: rastreio, status: status },
      })
    }

    function logAcao(app, usuarioId, acao, resultado, detalhe) {
      console.log(
        'APO_LOG ' +
          JSON.stringify({
            data: new Date().toISOString(),
            usuario: usuarioId || null,
            acao: acao,
            resultado: resultado,
            detalhe: detalhe || '',
          }),
      )
      try {
        var record = new Record(app.findCollectionByNameOrId('auditoria'))
        if (usuarioId) record.set('usuario', usuarioId)
        record.set('acao', String(acao).slice(0, 100))
        record.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        record.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(record)
      } catch (err) {
        console.log(
          'APO_LOG_FALHA_AUDITORIA ' + String(err && err.message ? err.message : err).slice(0, 200),
        )
      }
    }

    // Papéis da casa: users.role = autor | editor | admin.
    function papelDe(auth) {
      var papel = ''
      try {
        papel = auth.getString('role') || ''
      } catch (_) {}
      return papel
    }

    // Resolve o user do autor da obra (obras.autor_id; reserva: autores.usuario).
    function autorDaObra(app, obra) {
      var userId = obra.getString('autor_id') || ''
      if (userId) return userId
      try {
        var autorId = obra.getString('autor')
        if (autorId) {
          var perfil = app.findRecordById('autores', autorId)
          return perfil.getString('usuario') || ''
        }
      } catch (_) {}
      return ''
    }

    function usuariosPorPapel(app, papel) {
      var saida = []
      try {
        var lista = app.findRecordsByFilter('users', "role = '" + papel + "'", '', 50, 0)
        for (var i = 0; i < lista.length; i++) saida.push(lista[i].id)
      } catch (_) {}
      return saida
    }

    function criarNotificacao(app, usuarioId, entregaId, decisao) {
      try {
        var not = new Record(app.findCollectionByNameOrId('notificacoes'))
        not.set('destinatario', usuarioId)
        not.set('titulo', 'O autor respondeu a uma entrega')
        not.set(
          'conteudo',
          decisao === 'aprovar'
            ? 'O autor APROVOU a entrega em Minha área.'
            : 'O autor PEDIU AJUSTES a uma entrega em Minha área.',
        )
        app.save(not)
      } catch (err) {
        console.log(
          'APO_RESPONDER notificacao_falhou editor=' +
            usuarioId +
            ' motivo=' +
            String(err && err.message ? err.message : err).slice(0, 200),
        )
      }
    }

    // ---------------------------------------------------- autor + guardas --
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
      entrega = e.app.findRecordById('entregas', entregaId)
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

    var autorUserId = autorDaObra(e.app, obra)
    if (!autorUserId || autorUserId !== auth.id) {
      logAcao(
        e.app,
        auth.id,
        'entrega_responder',
        'erro',
        'entrega=' + entregaId + ' motivo=nao_e_o_autor',
      )
      return erroPadronizado(
        403,
        'acesso_negado',
        'Apenas o autor da obra pode responder a esta entrega.',
      )
    }

    var statusAtual = ''
    try {
      statusAtual = entrega.getString('status') || ''
    } catch (_) {}
    if (statusAtual !== 'aguardando_autor') {
      logAcao(
        e.app,
        auth.id,
        'entrega_responder',
        'erro',
        'entrega=' + entregaId + ' motivo=status_' + (statusAtual || 'vazio'),
      )
      return erroPadronizado(
        409,
        'status_invalido',
        'Esta entrega não está aguardando a resposta do autor.',
      )
    }

    // ----------------------------------------------------------- payload ---
    var dados = {}
    try {
      dados = e.request.body() || {}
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

    var anexo = null
    try {
      anexo = e.request.files().anexo || null
    } catch (_) {
      anexo = null
    }
    // multipart: e.request.files() pode não existir no JSVM — reserva via body
    if (!anexo) {
      try {
        anexo = dados.anexo && typeof dados.anexo === 'object' ? dados.anexo : null
      } catch (_) {
        anexo = null
      }
    }

    var MAX_ANEXO_BYTES = 25 * 1024 * 1024
    var MIME_ANEXO = {
      'application/pdf': true,
      'application/msword': true,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': true,
      'image/jpeg': true,
      'image/png': true,
    }

    if (anexo) {
      var okTipo = true
      try {
        var mime = String(anexo.contentType || anexo.type || '')
        okTipo = !!MIME_ANEXO[mime]
      } catch (_) {
        okTipo = false
      }
      var okTamanho = true
      try {
        var tam = Number(anexo.size || anexo.length || 0)
        okTamanho = tam > 0 && tam <= MAX_ANEXO_BYTES
      } catch (_) {
        okTamanho = false
      }
      if (!okTipo || !okTamanho) {
        return erroPadronizado(
          400,
          'anexo_invalido',
          'Anexo inválido: use pdf, doc, docx, jpg ou png de até 25 MB.',
        )
      }
    }

    // -------------------------------------------------------- gravação -----
    try {
      entrega.set('status', decisao === 'aprovar' ? 'aprovada' : 'ajustes_pedidos')
      entrega.set('comentario_autor', comentario)
      entrega.set('respondida_em', new Date().toISOString())
      if (decisao === 'aprovar') {
        entrega.set('aprovada_pelo_autor_em', new Date().toISOString())
      }
      if (anexo) {
        try {
          entrega.set('anexo_autor', anexo) // Upload de multipart via set
        } catch (errSet) {
          console.log(
            'APO_RESPONDER anexo_nao_gravado entrega=' +
              entregaId +
              ' motivo=' +
              String(errSet && errSet.message ? errSet.message : errSet).slice(0, 120),
          )
        }
      }
      e.app.save(entrega)
    } catch (errGravar) {
      return erroPadronizado(
        500,
        'gravacao_falhou',
        'Não foi possível gravar a resposta. Tente de novo.',
        errGravar,
        500,
      )
    }

    // Auditoria (padrão do projeto) + notificação dos editores.
    logAcao(
      e.app,
      auth.id,
      'entrega_respondida',
      'ok',
      'entrega=' + entregaId + ' obra=' + obraId + ' decisao=' + decisao,
    )

    var editores = usuariosPorPapel(e.app, 'editor').concat(usuariosPorPapel(e.app, 'admin'))
    for (var i = 0; i < editores.length; i++) {
      criarNotificacao(e.app, editores[i], entregaId, decisao)
    }

    return e.json(200, {
      ok: true,
      entrega: entregaId,
      status: entrega.getString('status'),
      respondida_em: entrega.getString('respondida_em') || '',
    })
  },
  $requireAuth(),
)
