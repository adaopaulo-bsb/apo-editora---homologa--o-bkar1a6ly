//
// 0033_atualiza_precos_parecer.js — atualiza as faixas de preço do serviço
// "Parecer" na coleção tabela_precos (PRODUÇÃO), padrão idempotente 0026/0027/0029.
//
// Valores exatos conferidos pelo usuário com a página de Orçamento do site
// (src/components/Orcamento.tsx, linhas 25/28/29):
//   parecer_ate_60k:     R$ 350–550   → 35000–55000 centavos
//   parecer_60k_120k:    R$ 550–800   → 55000–80000 centavos
//   parecer_acima_120k:  R$ 800–1100  → 80000–110000 centavos
//
// Modelo de vigência respeitado (0016/0020 e leitor em jobs_processor.js):
// UMA linha vigente por serviço (ativo=true, vigente_ate vazio; em caso de
// sobreposição vence a vigente_de mais recente). Como estas linhas são as
// únicas de cada código e seguem vigentes (a alteração é de VALOR, não de
// vigência), atualizamos as linhas em vigor NO PRÓPRIO REGISTRO — o histórico
// não tem o que preservar (vigente_de mantido, nenhuma linha é criada nem
// encerrada). Se o padrão do painel passar a encerrar vigência e criar nova
// linha, esta migração já não altera nada (valores já corretos) e não conflita.
//
// Idempotente: só grava quando o valor atual difere do desejado; se os três
// já estiverem corretos, não altera nenhum registro (a auditoria registra
// "ja_corretos" e não cria linha de mudança). NADA mais é tocado.
//
migrate(
  (app) => {
    var ALVOS = {
      parecer_ate_60k: { min: 35000, max: 55000 },
      parecer_60k_120k: { min: 55000, max: 80000 },
      parecer_acima_120k: { min: 80000, max: 110000 },
    }
    var CODIGOS = ['parecer_ate_60k', 'parecer_60k_120k', 'parecer_acima_120k']

    function auditoria(acao, resultado, detalhe) {
      try {
        var rec = new Record(app.findCollectionByNameOrId('auditoria'))
        rec.set('acao', String(acao).slice(0, 100))
        rec.set('resultado', resultado === 'erro' ? 'erro' : 'ok')
        rec.set('detalhe', String(detalhe || '').slice(0, 500))
        app.save(rec)
      } catch (err) {
        console.log('APO_PRECOS_0033 falha auditoria ' + String(err).slice(0, 150))
      }
    }

    function achar(colecao, filtro) {
      try {
        return app.findFirstRecordByFilter(colecao, filtro)
      } catch (_) {
        return null
      }
    }

    var mudancas = []
    var ausentes = []
    var jaCorretos = 0

    for (var i = 0; i < CODIGOS.length; i++) {
      var codigo = CODIGOS[i]
      var alvo = ALVOS[codigo]

      // Linha em vigor (mesma regra do leitor em jobs_processor.js): ativo=true,
      // vigente_de <= hoje e vigente_ate vazio; em caso de sobreposição vence a
      // vigente_de mais recente.
      var hoje = new Date().toISOString().slice(0, 10)
      var filtro =
        "servico_codigo = '" +
        codigo +
        "' && ativo = true && vigente_de <= '" +
        hoje +
        " 00:00:00.000Z' && (vigente_ate = '' || vigente_ate >= '" +
        hoje +
        " 00:00:00.000Z')"
      var rec = null
      try {
        var linhas = app.findRecordsByFilter('tabela_precos', filtro, '-vigente_de', 1, 0)
        if (linhas.length > 0) rec = linhas[0]
      } catch (_) {
        rec = null
      }
      if (!rec) {
        // Tolerante a data/hora da instância: cai para "ativa mais recente",
        // sem depender da comparação de datas.
        try {
          var ativas = app.findRecordsByFilter(
            'tabela_precos',
            "servico_codigo = '" + codigo + "' && ativo = true",
            '-vigente_de',
            1,
            0,
          )
          if (ativas.length > 0) rec = ativas[0]
        } catch (_) {
          rec = null
        }
      }

      if (!rec) {
        ausentes.push(codigo)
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
      // Campos de vigência e unidade permanecem EXATAMENTE como estão —
      // nada além dos dois campos de preço é gravado.
      app.save(rec)
      mudancas.push(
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

    if (ausentes.length > 0) {
      auditoria(
        'atualiza_precos_parecer',
        'erro',
        'abortado (parcial): linha vigente nao encontrada para ' + ausentes.join(','),
      )
      return
    }

    if (mudancas.length > 0) {
      auditoria(
        'atualiza_precos_parecer',
        'ok',
        'parecer: ' +
          mudancas.join(' | ') +
          ' (ja_corretos=' +
          jaCorretos +
          ') data=' +
          new Date().toISOString(),
      )
    } else {
      auditoria(
        'atualiza_precos_parecer',
        'ok',
        'ja_corretos: os 3 codigos do parecer ja tinham os valores alvo — nada alterado data=' +
          new Date().toISOString(),
      )
    }
  },
  (app) => {
    // Reversão: restaura os valores anteriores (histórico de 2026-11-10).
    try {
      var ANTERIORES = {
        parecer_ate_60k: { min: 29000, max: 45000 },
        parecer_60k_120k: { min: 45000, max: 69000 },
        parecer_acima_120k: { min: 69000, max: 89000 },
      }
      var cods = ['parecer_ate_60k', 'parecer_60k_120k', 'parecer_acima_120k']
      for (var j = 0; j < cods.length; j++) {
        var r = null
        try {
          r = app.findFirstRecordByFilter('tabela_precos', "servico_codigo = '" + cods[j] + "'")
        } catch (_) {}
        if (r) {
          r.set('preco_min_centavos', ANTERIORES[cods[j]].min)
          r.set('preco_max_centavos', ANTERIORES[cods[j]].max)
          app.save(r)
        }
      }
      console.log('APO_PRECOS_0033 down: valores anteriores restaurados')
    } catch (errDown) {
      console.log('APO_PRECOS_0033 down falhou: ' + String(errDown).slice(0, 150))
    }
  },
)
