//
// 0034_confirma_precos_parecer_e_faixa_raio_x.js — confirmação + backfill
// (PRODUÇÃO), padrão idempotente 0026/0027/0029/0033.
//
// Duas etapas, ambas idempotentes (reexecutar não muda nada):
//
// (A) Parecer em tabela_precos — CONFIRMAÇÃO, esperada em no-op: a migração
//     0033 já gravou os valores corretos em produção (verificado por leitura:
//     parecer_ate_60k 35000/55000, parecer_60k_120k 55000/80000,
//     parecer_acima_120k 80000/110000, updated 2026-12-03 17:09). Se por
//     qualquer motivo os valores não estiverem lá, esta migração grava os
//     mesmos alvos — os registros em vigência são atualizados NO PRÓPRIO
//     registro (alteração de VALOR, não de vigência). Auditoria só quando
//     algo muda ou falta.
//
// (B) Faixa de preço espelhada no registro raio_x da obra da Tati
//     (tgj7qsrl7npuyfo, id 0mbt9x7o3voqtq7): o registro foi gravado ANTES da
//     0033 e espelha a faixa ANTIGA do parecer (faixa_preco_min 29000 /
//     max 45000 → o editor via "R$ 290,00 a R$ 450,00"). O backfill recalcula
//     a faixa PELA MESMA REGRA do pipeline (faixasDaObra: código pela
//     contagem de palavras da obra + nota de prontidão; leitor de
//     tabela_precos/tabela_prazos em vigor) e grava só quando difere.
//     obras.palavras está 0 na obra — pelo mesmo filtro do pipeline
//     (palavras <= 60000), o código é parecer_ate_60k ⇒ 35000/55000, prazo
//     3 a 5 dias úteis (tabela_prazos, mesma vigência). Auditoria registra
//     antigo→novo. Executar o Raio-X de novo NÃO é necessário para a faixa:
//     o editor vê o valor corrigido na ficha da obra (EditorObra.tsx lê os
//     campos espelhados do registro raio_x mais recente).
//
// Proteções:
//   - Parte B só toca registros raio_x da obra tgj7qsrl7npuyfo (id exato do
//     registro conferido em produção); nenhuma outra obra ou análise.
//   - Se a tabela_precos ou tabela_prazos não tiver a linha do código,
//     o backfill dessa parte é abortado com auditoria de erro (nunca grava
//     faixa vazia).
//
migrate(
  (app) => {
    var ALVOS = {
      parecer_ate_60k: { min: 35000, max: 55000 },
      parecer_60k_120k: { min: 55000, max: 80000 },
      parecer_acima_120k: { min: 80000, max: 110000 },
    }
    var CODIGOS = ['parecer_ate_60k', 'parecer_60k_120k', 'parecer_acima_120k']

    var OBRA_TATI = 'tgj7qsrl7npuyfo'

    function auditoria(acao, resultado, detalhe) {
      try {
        var rec = new Record(app.findCollectionByNameOrId('auditoria'))
        rec.set('acao', String(acao).slice(0, 100))
        rec.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        rec.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(rec)
      } catch (err) {
        console.log('APO_0034 falha auditoria ' + String(err).slice(0, 150))
      }
    }

    function emVigor(colecao, codigo, campoMin, campoMax) {
      var hoje = new Date().toISOString().slice(0, 10)
      var filtro =
        "servico_codigo = '" +
        codigo +
        "' && ativo = true && vigente_de <= '" +
        hoje +
        " 00:00:00.000Z' && (vigente_ate = '' || vigente_ate >= '" +
        hoje +
        " 00:00:00.000Z')"
      try {
        var linhas = app.findRecordsByFilter(colecao, filtro, '-vigente_de', 1, 0)
        if (linhas.length > 0) return linhas[0]
      } catch (_) {}
      // Tolerante a relógio da instância: linha ativa mais recente.
      try {
        var ativas = app.findRecordsByFilter(
          colecao,
          "servico_codigo = '" + codigo + "' && ativo = true",
          '-vigente_de',
          1,
          0,
        )
        if (ativas.length > 0) return ativas[0]
      } catch (_) {}
      return null
    }

    // ---------- (A) confirmação dos preços do Parecer ----------
    var mudancasA = []
    var ausentesA = []
    var jaCorretos = 0
    for (var i = 0; i < CODIGOS.length; i++) {
      var codigo = CODIGOS[i]
      var alvo = ALVOS[codigo]
      var rec = emVigor('tabela_precos', codigo)
      if (!rec) {
        ausentesA.push(codigo)
        continue
      }
      var minAtual = rec.getInt('preco_min_centavos')
      var maxAtual = rec.getInt('preco_max_centavos')
      if (minAtual === alvo.min && maxAtual === alvo.max) {
        jaCorretos++
        continue
      }
      rec.set('preco_min_centavos', alvo.min)
      rec.set('preco_max_centavos', alvo.max)
      app.save(rec)
      mudancasA.push(
        codigo +
          ':' +
          minAtual +
          '-' +
          maxAtual +
          '=>' +
          alvo.min +
          '-' +
          alvo.max +
          '(id=' +
          rec.id +
          ')',
      )
    }
    if (ausentesA.length > 0) {
      auditoria(
        'confirma_precos_parecer',
        'erro',
        'linha vigente nao encontrada para ' + ausentesA.join(','),
      )
    } else if (mudancasA.length > 0) {
      auditoria(
        'confirma_precos_parecer',
        'ok',
        'parecer: ' + mudancasA.join(' | ') + ' (ja_corretos=' + jaCorretos + ')',
      )
    } else {
      auditoria(
        'confirma_precos_parecer',
        'ok',
        'ja_corretos: 3 codigos do parecer com os valores alvo — nada alterado (no-op esperado; 0033 já gravou) data=' +
          new Date().toISOString(),
      )
    }

    // ---------- (B) faixa espelhada do raio_x da obra da Tati ----------
    try {
      var rxs = app.findRecordsByFilter('raio_x', "obra = '" + OBRA_TATI + "'", '-created', 10, 0)
      for (var r = 0; r < rxs.length; r++) {
        var rx = rxs[r]
        // Código do serviço pela MESMA regra do pipeline (faixasDaObra):
        // palavras <= 60000 ⇒ parecer_ate_60k; <= 120000 ⇒ parecer_60k_120k;
        // acima ⇒ parecer_acima_120k.
        var palavras = Math.max(0, Math.round(Number(rx.getInt('obra_palavras') || 0)))
        if (!palavras) {
          // Reserva: contagem da própria obra, se preenchida.
          try {
            var obraRec = app.findRecordById('obras', OBRA_TATI)
            palavras = Math.max(0, Math.round(Number(obraRec.getInt('palavras') || 0)))
          } catch (_) {}
        }
        var codigoServico =
          palavras <= 60000
            ? 'parecer_ate_60k'
            : palavras <= 120000
              ? 'parecer_60k_120k'
              : 'parecer_acima_120k'

        var preco = emVigor('tabela_precos', codigoServico)
        var prazo = emVigor('tabela_prazos', codigoServico)
        if (!preco || !prazo) {
          auditoria(
            'backfill_faixa_raio_x',
            'erro',
            'abortado: linha em vigor ausente (' +
              codigoServico +
              ') para obra=' +
              OBRA_TATI +
              ' raio_x=' +
              rx.id,
          )
          continue
        }
        var pMin = preco.getInt('preco_min_centavos')
        var pMax = preco.getInt('preco_max_centavos')
        var zMin = prazo.getInt('prazo_min_dias_uteis')
        var zMax = prazo.getInt('prazo_max_dias_uteis')

        var minAntigo = rx.getInt('faixa_preco_min')
        var maxAntigo = rx.getInt('faixa_preco_max')
        var zMinAntigo = rx.getInt('faixa_prazo_min_dias')
        var zMaxAntigo = rx.getInt('faixa_prazo_max_dias')
        if (
          minAntigo === pMin &&
          maxAntigo === pMax &&
          zMinAntigo === zMin &&
          zMaxAntigo === zMax
        ) {
          continue // idempotente: já correto
        }
        rx.set('faixa_preco_min', pMin)
        rx.set('faixa_preco_max', pMax)
        rx.set('faixa_prazo_min_dias', zMin)
        rx.set('faixa_prazo_max_dias', zMax)
        app.save(rx)
        auditoria(
          'backfill_faixa_raio_x',
          'ok',
          'obra=' +
            OBRA_TATI +
            ' raio_x=' +
            rx.id +
            ' codigo=' +
            codigoServico +
            ' preco antigo=' +
            minAntigo +
            '-' +
            maxAntigo +
            '=>novo=' +
            pMin +
            '-' +
            pMax +
            ' prazo antigo=' +
            zMinAntigo +
            '-' +
            zMaxAntigo +
            '=>novo=' +
            zMin +
            '-' +
            zMax,
        )
      }
    } catch (errB) {
      auditoria(
        'backfill_faixa_raio_x',
        'erro',
        'falha: ' + String(errB && errB.message ? errB.message : errB).slice(0, 200),
      )
    }
  },
  (app) => {
    // Reversão: restaura a faixa antiga do raio_x da Tati (preço/prazo) — os
    // preços da tabela_precos seguem os alvos (a reversão da 0033 já cobria
    // o estado anterior deles; aqui só a espelhagem do registro volta).
    try {
      var rxs = app.findRecordsByFilter('raio_x', "obra = 'tgj7qsrl7npuyfo'", '-created', 10, 0)
      for (var i = 0; i < rxs.length; i++) {
        var rx = rxs[i]
        if (rx.getInt('faixa_preco_min') === 35000 && rx.getInt('faixa_preco_max') === 55000) {
          rx.set('faixa_preco_min', 29000)
          rx.set('faixa_preco_max', 45000)
          rx.set('faixa_prazo_min_dias', 3)
          rx.set('faixa_prazo_max_dias', 5)
          app.save(rx)
        }
      }
      console.log('APO_0034 down: faixa do raio_x da Tati restaurada (29000/45000)')
    } catch (errDown) {
      console.log('APO_0034 down falhou: ' + String(errDown).slice(0, 150))
    }
  },
)
