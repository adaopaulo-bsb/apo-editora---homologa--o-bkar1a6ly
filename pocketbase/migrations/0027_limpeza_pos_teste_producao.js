//
// 0027_limpeza_pos_teste_producao.js — limpeza cirúrgica PÓS-TESTE
// (rodada 2026-12-02), para aplicar em PRODUÇÃO.
//
// Contexto: um teste real de cadastro foi concluído com sucesso em produção
// com a conta adaopaulo+teste1@gmail.com (cadastro + confirmação de e-mail
// funcionando). Esta migração apaga APENAS essa conta de teste e os registros
// ligados a ela, e remove a chave residual de config do cron antigo
// ("promocao_editor_aplicada"). A fila de promoção do Adão
// ("promover_para_editor:adaopaulo@gmail.com") NÃO é tocada.
//
// Proteções:
//   - O usuário de teste é localizado SOMENTE pelo e-mail exato
//     adaopaulo+teste1@gmail.com.
//   - Antes de qualquer exclusão, verifica que Adão (adaopaulo@gmail.com) e
//     Tati (figadoecoracao@gmail.com) existem; aborta sem apagar nada caso
//     contrário.
//   - Depois das exclusões, verifica de novo; se Adão/Tati desaparecerem,
//     registra auditoria de erro (nada além do usuário de teste foi alvo).
//   - Idempotente: sem usuário de teste nem chave residual, não faz nada.
//
migrate(
  (app) => {
    var EMAIL_TESTE = 'adaopaulo+teste1@gmail.com'
    var CHAVE_RESIDUAL = 'promocao_editor_aplicada'
    var CHAVE_PROTEGIDA = 'promover_para_editor:adaopaulo@gmail.com'
    var EMAIL_ADAO = 'adaopaulo@gmail.com'
    var EMAIL_TATI = 'figadoecoracao@gmail.com'

    function achar(campo, valor) {
      try {
        return app.findFirstRecordByFilter(campo, "id != '' && " + valor)
      } catch (_) {
        return null
      }
    }

    function apagarVarios(colecao, filtro) {
      var removidos = 0
      var lote
      do {
        lote = []
        try {
          lote = app.findRecordsByFilter(colecao, filtro, '', 200, 0)
        } catch (_) {}
        for (var i = 0; i < lote.length; i++) {
          try {
            app.delete(lote[i])
            removidos++
          } catch (errDel) {
            console.log(
              'APO_LIMPEZA_0027 falha ' +
                colecao +
                '=' +
                lote[i].id +
                ' ' +
                String(errDel).slice(0, 150),
            )
            break // evita laço infinito no mesmo registro
          }
        }
      } while (lote.length >= 200 && removidos < 2000)
      return removidos
    }

    function auditoria(acao, resultado, detalhe) {
      try {
        var rec = new Record(app.findCollectionByNameOrId('auditoria'))
        rec.set('acao', String(acao).slice(0, 100))
        rec.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        rec.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(rec)
      } catch (err) {
        console.log('APO_LIMPEZA_0027 falha auditoria ' + String(err).slice(0, 150))
      }
    }

    // ---------- proteção: Adão e Tati devem existir ANTES ----------
    var adaoAntes = achar('users', "email = '" + EMAIL_ADAO + "'")
    var tatiAntes = achar('users', "email = '" + EMAIL_TATI + "'")
    if (!adaoAntes || !tatiAntes) {
      auditoria(
        'limpeza_pos_teste',
        'erro',
        'abortado: Adão ou Tati ausentes (adao=' +
          (adaoAntes ? adaoAntes.id : 'x') +
          ' tati=' +
          (tatiAntes ? tatiAntes.id : 'x') +
          ')',
      )
      return // não apaga NADA
    }

    var removidos = {}

    // ---------- usuário de teste (SOMENTE por este e-mail) ----------
    var usuario = achar('users', "email = '" + EMAIL_TESTE + "'")

    if (usuario) {
      var uid = usuario.id

      // linha em autores
      var autorTeste = achar('autores', "usuario = '" + uid + "'")
      if (autorTeste) {
        // obras do usuário de teste e dependentes por obra
        var obras = []
        try {
          obras = app.findRecordsByFilter('obras', "autor_id = '" + uid + "'", '', 200, 0)
        } catch (_) {}
        for (var o = 0; o < obras.length; o++) {
          var obraId = obras[o].id
          var colecoesPorObra = [
            'questionarios',
            'arquivos',
            'jobs',
            'raio_x',
            'metricas_obra',
            'entregas',
            'revisoes_humanas',
            'pedidos',
            'contatos_comerciais',
            'designacoes',
            'recados',
          ]
          for (var c = 0; c < colecoesPorObra.length; c++) {
            var nomeColecao = colecoesPorObra[c]
            var dependente = []
            try {
              dependente = app.findRecordsByFilter(
                nomeColecao,
                "obra = '" + obraId + "'",
                '',
                200,
                0,
              )
            } catch (_) {}
            for (var d = 0; d < dependente.length; d++) {
              try {
                app.delete(dependente[d])
                removidos[nomeColecao] = (removidos[nomeColecao] || 0) + 1
              } catch (errDep) {
                console.log(
                  'APO_LIMPEZA_0027 falha ' +
                    nomeColecao +
                    '=' +
                    dependente[d].id +
                    ' ' +
                    String(errDep).slice(0, 150),
                )
              }
            }
          }
          try {
            app.delete(obras[o])
            removidos['obras'] = (removidos['obras'] || 0) + 1
          } catch (errObra) {
            console.log(
              'APO_LIMPEZA_0027 falha obra=' + obraId + ' ' + String(errObra).slice(0, 150),
            )
          }
        }
        try {
          app.delete(autorTeste)
          removidos['autores'] = 1
        } catch (errAutor) {
          console.log('APO_LIMPEZA_0027 falha autores ' + String(errAutor).slice(0, 150))
        }
      }

      // relação direta com users
      removidos['notificacoes'] = apagarVarios('notificacoes', "destinatario = '" + uid + "'")
      removidos['recados'] = apagarVarios('recados', "autor_recado = '" + uid + "'")
      removidos['contatos_comerciais'] = apagarVarios(
        'contatos_comerciais',
        "usuario_id = '" + uid + "'",
      )
      removidos['revisoes_humanas'] = apagarVarios('revisoes_humanas', "editor_id = '" + uid + "'")
      removidos['etapas'] = apagarVarios('etapas', "editor_id = '" + uid + "'")
      removidos['designacoes'] = apagarVarios('designacoes', "editor = '" + uid + "'")
      removidos['auditoria'] = apagarVarios(
        'auditoria',
        "usuario = '" + uid + "' || detalhe ~ '" + EMAIL_TESTE + "' || entidade_id = '" + uid + "'",
      )

      try {
        app.delete(usuario)
        removidos['users'] = 1
      } catch (errUser) {
        console.log('APO_LIMPEZA_0027 falha users ' + String(errUser).slice(0, 200))
        auditoria(
          'limpeza_pos_teste',
          'erro',
          'falha ao apagar usuário de teste: ' + String(errUser).slice(0, 200),
        )
      }
    } else {
      removidos['users'] = 0
    }

    // ---------- chave residual de config (cron antigo) ----------
    var chaveResidual = achar('config', "chave = '" + CHAVE_RESIDUAL + "'")
    if (chaveResidual) {
      try {
        app.delete(chaveResidual)
        removidos['config_promocao_editor_aplicada'] = 1
      } catch (errCfg) {
        console.log('APO_LIMPEZA_0027 falha config ' + String(errCfg).slice(0, 150))
      }
    }

    // ---------- verificação pós (proteção Adão/Tati + fila intacta) ----------
    var adaoDepois = achar('users', "email = '" + EMAIL_ADAO + "'")
    var tatiDepois = achar('users', "email = '" + EMAIL_TATI + "'")
    var filaAdao = achar('config', "chave = '" + CHAVE_PROTEGIDA + "'")
    var testeDepois = achar('users', "email = '" + EMAIL_TESTE + "'")

    auditoria(
      'limpeza_pos_teste',
      !testeDepois && adaoDepois && tatiDepois && filaAdao ? 'ok' : 'erro',
      'removidos=' +
        JSON.stringify(removidos) +
        ' teste_existe=' +
        (testeDepois ? 'sim' : 'nao') +
        ' adao=' +
        (adaoDepois ? adaoDepois.id : 'x') +
        ' tati=' +
        (tatiDepois ? tatiDepois.id : 'x') +
        ' fila_adao=' +
        (filaAdao ? 'presente' : 'AUSENTE'),
    )
  },
  (app) => {
    // Reversão: NADA é restaurado — exclusão de dados de teste é destrutiva.
    // Apenas devolve a chave residual (inativa) para não quebrar históricos.
    try {
      var existe = app.findFirstRecordByFilter('config', "chave = 'promocao_editor_aplicada'")
      if (!existe) {
        var rec = new Record(app.findCollectionByNameOrId('config'))
        rec.set('chave', 'promocao_editor_aplicada')
        rec.set('valor', 'revertido (inativo)')
        rec.set('descricao', 'Chave residual devolvida pela reversão da 0027 (inativa).')
        app.save(rec)
      }
    } catch (_) {}
  },
)
