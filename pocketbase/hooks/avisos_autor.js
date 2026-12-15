// pocketbase/hooks/avisos_autor.js
//
// Fase 6 + Raio-X: avisos ao AUTOR e aos EDITORES.
//   - entrega com aprovação do autor (precisa_aprovacao=true);
//   - recado novo sobre a obra;
//   - Raio-X pronto (registro raio_x com status "pronto").
// O AUTOR recebe uma linha em notificacoes e um E-MAIL CURTO com o link
// /minha-area — SEM conteúdo (nem nota, resumo, trecho, título da obra ou
// recado). Os EDITORES recebem só notificação (sem e-mail).
//
// EMAIL nativo: PocketBase embute um cliente SMTP, ativado por variáveis de
// ambiente (SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, SMTP_SENDER).
// Sem SMTP_HOST, registra a pendência na auditoria (acao=avisos_email_sem_smtp)
// e a notificação in-app é gravada do mesmo jeito.
//
// Auditoria: coleção auditoria (usuario, acao, resultado, detalhe) — só ids e
// contagens, NUNCA conteúdo.
//
// IMPORTANTE (Skip Cloud): callbacks do JSVM executam em outra VM — TODA função
// auxiliar é declarada DENTRO do callback. Um único callback atende as três
// coleções (pós-commit, depois de gravar), e cada ramo é protegido por try:
// nenhum aviso derruba a operação principal.
//

cronAdd('apoAvisosHealthcheck', '0 3 * * *', function () {
  // job vazio de healthcheck: garante que o hook carrega sem erros no deploy.
  // NÃO cria nem apaga dados.
  console.log('APO_AVISOS ok')
})

onRecordAfterCreateSuccess(
  function (e) {
    function resumoErro(err) {
      return String(err && err.message ? err.message : err).slice(0, 200)
    }

    function colecaoDe(rec) {
      try {
        return rec.collection().name
      } catch (_) {
        return ''
      }
    }

    // Link base: SITE_URL do ambiente; vazio ⇒ caminho relativo.
    function SITE_LINK() {
      var base = ''
      try {
        base = $os.getenv('SITE_URL') || ''
      } catch (_) {}
      if (!base) return ''
      return base.replace(/\/+$/, '')
    }

    // Auditoria (padrão da migração 0005): só ids/contagens, NUNCA conteúdo.
    function registrarAuditoria(app, detalhe, resultado) {
      try {
        var rec = new Record(app.findCollectionByNameOrId('auditoria'))
        rec.set('acao', 'avisos_autor')
        rec.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        rec.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(rec)
      } catch (err) {
        console.log('APO_AVISOS auditoria_falhou motivo=' + resumoErro(err))
      }
    }

    // Resolve o user do autor da obra: obras.autor_id; reserva obras.autor
    // (perfil autores.usuario). TODA falha vira string vazia.
    function resolverAutorDaObra(app, obraId) {
      var obra = null
      try {
        obra = app.findRecordById('obras', obraId)
      } catch (_) {
        return ''
      }
      if (!obra) return ''
      var autorUserId = ''
      try {
        autorUserId = obra.getString('autor_id') || ''
      } catch (_) {}
      if (!autorUserId) {
        try {
          var autorId = obra.getString('autor') || ''
          if (autorId) {
            var perfil = app.findRecordById('autores', autorId)
            autorUserId = perfil.getString('usuario') || ''
          }
        } catch (_) {}
      }
      return autorUserId
    }

    // Linha na coleção notificacoes (destinatario, titulo, conteudo).
    function criarNotificacao(app, usuarioId, entidadeId, tipo) {
      try {
        var not = new Record(app.findCollectionByNameOrId('notificacoes'))
        var titulo = 'Há novidade sobre a sua obra'
        var corpo =
          tipo === 'entrega'
            ? 'Uma nova entrega da sua obra está aguardando a sua resposta em Minha área.'
            : 'Há um recado novo sobre a sua obra em Minha área.'
        if (tipo === 'raiox') {
          titulo = 'Seu Raio-X está pronto'
          corpo = 'Seu Raio-X está pronto. Acesse Minha área para vê-lo.'
        } else if (tipo === 'raiox_editor') {
          titulo = 'Raio-X pronto'
          corpo = 'Um Raio-X foi concluído e está disponível para consulta no painel.'
        } else if (tipo === 'apo_audio') {
          titulo = 'Seu áudio está pronto'
          corpo = 'A versão de áudio da sua obra está aguardando a sua resposta em Minha área.'
        }
        not.set('destinatario', usuarioId)
        not.set('titulo', titulo)
        not.set('conteudo', corpo)
        app.save(not)
        console.log(
          'APO_AVISOS notificacao criada usuario=' +
            usuarioId +
            ' tipo=' +
            tipo +
            ' entidade=' +
            entidadeId,
        )
      } catch (err) {
        console.log(
          'APO_AVISOS notificacao_falhou usuario=' +
            usuarioId +
            ' tipo=' +
            tipo +
            ' motivo=' +
            resumoErro(err),
        )
      }
    }

    // E-MAIL CURTO, SEM CONTEÚDO. Se o SMTP não estiver configurado, registra a
    // pendência e NÃO quebra o fluxo.
    function enviarEmailAviso(app, usuarioId, tipo) {
      var email = ''
      var nome = ''
      try {
        var u = app.findRecordById('users', usuarioId)
        email = u.email()
        nome = u.getString('name') || ''
      } catch (_) {}
      if (!email) return 'sem_email'

      var smtpHost = ''
      try {
        smtpHost = $os.getenv('SMTP_HOST') || ''
      } catch (_) {}
      if (!smtpHost) {
        registrarAuditoria(
          app,
          'usuario=' + usuarioId + ' tipo=' + tipo + ' acao=avisos_email_sem_smtp',
          'aviso',
        )
        return 'sem_smtp'
      }

      // Raio-X / Áudio prontos: assunto e texto curtos, SEM nota, resumo ou trecho.
      var ehRaioX = tipo === 'raiox'
      var assunto = ehRaioX
        ? 'Seu Raio-X está pronto'
        : tipo === 'apo_audio'
          ? 'Seu áudio está pronto'
          : 'Há novidade sobre a sua obra'
      var frase = ehRaioX
        ? 'Seu Raio-X está pronto na APO Editora.'
        : tipo === 'apo_audio'
          ? 'O áudio da sua obra está pronto na APO Editora.'
          : 'Há novidade sobre a sua obra na APO Editora.'
      var complemento = ehRaioX
        ? 'Acesse Minha área para ver.'
        : 'Acesse Minha área para ver o que mudou.'
      var linkBase = SITE_LINK()
      var corpoTexto =
        'Olá' +
        (nome ? ', ' + nome : '') +
        '.\n\n' +
        frase +
        ' ' +
        complemento +
        '\n\n' +
        linkBase +
        '/minha-area\n\n' +
        'Equipe APO Editora'
      var corpoHtml =
        '<p>Olá' +
        (nome ? ', <strong>' + nome + '</strong>' : '') +
        '.</p>' +
        '<p>' +
        frase +
        ' <a href="' +
        linkBase +
        '/minha-area">Acesse Minha área</a> ' +
        (tipo === 'apo_audio'
          ? 'para responder.'
          : ehRaioX
            ? 'para ver.'
            : 'para ver o que mudou.') +
        '</p>' +
        '<p>Equipe APO Editora</p>'

      try {
        var remetente = ''
        try {
          remetente = app.settings().meta.senderAddress || ''
        } catch (_) {}
        if (!remetente) {
          remetente =
            $os.getenv('SMTP_SENDER') || $os.getenv('SMTP_USERNAME') || 'no-reply@apoeditora.com.br'
        }
        var mensagem = new MailerMessage({
          from: { address: remetente, name: 'APO Editora' },
          to: [{ address: email }],
          subject: assunto,
          html: corpoHtml,
          text: corpoTexto,
        })
        app.newMailClient().send(mensagem)
        return 'enviado'
      } catch (err) {
        registrarAuditoria(
          app,
          'usuario=' + usuarioId + ' tipo=' + tipo + ' motivo=' + resumoErro(err).slice(0, 120),
          'erro',
        )
        return 'falhou'
      }
    }

    function avisarAutorEntrega(app, entrega) {
      var precisa = false
      try {
        precisa = entrega.getBool('precisa_aprovacao')
      } catch (_) {}
      if (!precisa) return

      var obraId = ''
      try {
        obraId = entrega.getString('obra')
      } catch (_) {}
      if (!obraId) {
        console.log('APO_AVISOS entrega=' + entrega.id + ' motivo=sem_obra')
        return
      }
      var autorUserId = resolverAutorDaObra(app, obraId)
      if (!autorUserId) {
        console.log('APO_AVISOS entrega=' + entrega.id + ' motivo=autor_nao_resolvido')
        return
      }
      criarNotificacao(app, autorUserId, entrega.id, 'entrega')
      var resultadoEmail = enviarEmailAviso(app, autorUserId, 'entrega')
      registrarAuditoria(
        app,
        'entrega=' + entrega.id + ' obra=' + obraId + ' email=' + resultadoEmail,
        'aviso',
      )
    }

    function avisarAutorRecado(app, recado) {
      var obraId = ''
      try {
        obraId = recado.getString('obra')
      } catch (_) {}
      if (!obraId) {
        console.log('APO_AVISOS recado=' + recado.id + ' motivo=sem_obra')
        return
      }
      var autorUserId = resolverAutorDaObra(app, obraId)
      if (!autorUserId) {
        console.log('APO_AVISOS recado=' + recado.id + ' motivo=autor_nao_resolvido')
        return
      }
      // NÃO avisa o autor quando o próprio autor escreveu o recado.
      var autorRecado = ''
      try {
        autorRecado = recado.getString('autor_recado')
      } catch (_) {}
      if (autorRecado === autorUserId) {
        console.log('APO_AVISOS recado=' + recado.id + ' motivo=autor_e_remetente')
        return
      }
      criarNotificacao(app, autorUserId, recado.id, 'recado')
      var resultadoEmail = enviarEmailAviso(app, autorUserId, 'recado')
      registrarAuditoria(
        app,
        'recado=' + recado.id + ' obra=' + obraId + ' email=' + resultadoEmail,
        'aviso',
      )
    }

    // Raio-X pronto: AUTOR recebe notificação + e-mail curto; EDITORES só
    // notificação. Nada da análise (nota, resumo, trechos) sai aqui.
    function avisarAutorRaioX(app, rx) {
      var status = ''
      try {
        status = rx.getString('status')
      } catch (_) {}
      if (status !== 'pronto') return

      var obraId = ''
      try {
        obraId = rx.getString('obra')
      } catch (_) {}
      var autorUserId = ''
      try {
        autorUserId = obraId ? resolverAutorDaObra(app, obraId) : ''
      } catch (_) {}
      if (autorUserId) {
        criarNotificacao(app, autorUserId, rx.id, 'raiox')
        var resultadoEmail = enviarEmailAviso(app, autorUserId, 'raiox')
        registrarAuditoria(
          app,
          'raio_x=' + rx.id + ' obra=' + obraId + ' email=' + resultadoEmail,
          'aviso',
        )
      } else {
        console.log('APO_AVISOS raio_x=' + rx.id + ' motivo=autor_nao_resolvido')
      }

      var editores = []
      try {
        editores = app.findRecordsByFilter('users', "role = 'editor'", '', 200, 0)
      } catch (_) {}
      for (var i = 0; i < editores.length; i++) {
        if (editores[i].id !== autorUserId) {
          criarNotificacao(app, editores[i].id, rx.id, 'raiox_editor')
        }
      }
    }

    var app = e.app
    var nomeColecao = colecaoDe(e.record)
    function avisarAutorApoAudio(app, entrega) {
      var status = ''
      try {
        status = entrega.getString('status')
      } catch (_) {}
      if (status !== 'aguardando_autor') return

      var obraId = ''
      try {
        obraId = entrega.getString('obra')
      } catch (_) {}
      if (!obraId) {
        console.log('APO_AVISOS apo_audio_entrega=' + entrega.id + ' motivo=sem_obra')
        return
      }
      var autorUserId = resolverAutorDaObra(app, obraId)
      if (!autorUserId) {
        console.log('APO_AVISOS apo_audio_entrega=' + entrega.id + ' motivo=autor_nao_resolvido')
        return
      }
      // E-mail curto "Seu áudio está pronto", SEM conteúdo (nem trecho do
      // roteiro, nem comentário do autor, nem nome de arquivo).
      criarNotificacao(app, autorUserId, entrega.id, 'apo_audio')
      var resultadoEmail = enviarEmailAviso(app, autorUserId, 'apo_audio')
      registrarAuditoria(
        app,
        'apo_audio_entrega=' + entrega.id + ' obra=' + obraId + ' email=' + resultadoEmail,
        'aviso',
      )
      // Editores: só notificação (o editor acabou de criar a entrega).
    }

    try {
      if (nomeColecao === 'raio_x') avisarAutorRaioX(app, e.record)
      else if (nomeColecao === 'entregas') avisarAutorEntrega(app, e.record)
      else if (nomeColecao === 'recados') avisarAutorRecado(app, e.record)
      else if (nomeColecao === 'apo_audio_entregas') avisarAutorApoAudio(app, e.record)
    } catch (err) {
      console.log(
        'APO_AVISOS falha_pos_' +
          nomeColecao +
          ' registro=' +
          e.record.id +
          ' motivo=' +
          resumoErro(err),
      )
    }
    e.next()
  },
  'entregas',
  'recados',
  'raio_x',
  'apo_audio_entregas',
)
