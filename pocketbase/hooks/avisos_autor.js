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
      // Exclusivamente homologação: sem mensagens externas. Notificações internas preservadas.
      return 'desativado_homologacao'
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
        var resultadoEmail = 'capturado_homologacao'
        try {
          var mail = new Record(app.findCollectionByNameOrId('apo_emails_hml'))
          mail.set('obra', obraId)
          mail.set('destinatario', autorUserId)
          mail.set('evento', 'raio_x_pronto')
          mail.set('assunto', '[HOMOLOGAÇÃO] Seu Raio-X está pronto')
          mail.set(
            'corpo',
            'Consulte o diagnóstico gratuito e simule os serviços editoriais. A proposta depende da validação da equipe; nenhuma cobrança automática.',
          )
          mail.set('caminho', '/minha-area/obra/' + obraId + '#orcamento-comercial')
          mail.set('chave', 'raiox:' + rx.id)
          app.save(mail)
        } catch (_) {
          resultadoEmail = 'captura_falhou_ou_duplicada'
        }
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
    try {
      if (nomeColecao === 'raio_x') avisarAutorRaioX(app, e.record)
      else if (nomeColecao === 'entregas') avisarAutorEntrega(app, e.record)
      else if (nomeColecao === 'recados') avisarAutorRecado(app, e.record)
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
)
