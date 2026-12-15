//
// pocketbase/migrations/0022_raio_x_ajustes.js — Fase 5, ajustes do Raio-X.
//
// (1) config raio_x_limite_caracteres = 60000 — limite de caracteres do
//     manuscrito analisados pelo Raio-X (aplicado no servidor, editável).
// (4) config ia_custo_1k_entrada_centavos = "0.2" e
//     ia_custo_1k_saida_centavos = "1.0" — preços por MIL TOKENS em
//     CENTAVOS DE DÓLAR com decimais (0,2 ⇒ US$ 0,002/1k entrada). Guardados
//     como texto na config (valor é text) e interpretados com parseFloat no
//     servidor — NUNCA arredondados para inteiro.
//     Config ia_teto_diario_usd = "5" — teto diário de gasto com IA real em
//     DÓLARES; ao atingir, a análise cai para a simulada (no hook, não aqui).
// (5) campos modelo / tokens_in / tokens_out / caracteres_analisados na
//     coleção raio_x (number só aceita inteiro; para decimais usa-se a config
//     em texto, acima — aqui são contagens, inteiro é correto).
// (6) createRule de obras, questionarios e arquivos exige
//     @request.auth.verified = true (e-mail confirmado).
// (7) config raio_x_gratuitos_por_conta = 2 — a recusa do terceiro acontece
//     no hook de gatilho (arquivos_raio_x.js), não nesta migração.
// (8) listRule/viewRule de raio_x: o autor vê só os das próprias obras
//     (editor deixa de listar; admin mantém acesso).
//
// Idempotente: seeds com ensureConfig e campos com getByName (nada duplica
// quando re-aplicado em uma cópia vazia do projeto).
//
migrate(
  (app) => {
    function ensureConfig(chave, valor, descricao) {
      try {
        app.findFirstRecordByFilter('config', "chave = '" + chave + "'")
        return // já existe — não sobrescreve (editável pelo painel)
      } catch (_) {}
      var rec = new Record(app.findCollectionByNameOrId('config'))
      rec.set('chave', chave)
      rec.set('valor', valor)
      rec.set('descricao', descricao)
      app.save(rec)
    }

    // (1) limite de caracteres analisados pelo Raio-X
    ensureConfig(
      'raio_x_limite_caracteres',
      '60000',
      'Número máximo de caracteres do manuscrito analisados pelo Raio-X (o corte prefere o fim de um capítulo).',
    )

    // (4) preços em centavos de dólar por mil tokens (decimais) e teto diário
    ensureConfig(
      'ia_custo_1k_entrada_centavos',
      '0.2',
      'Custo por 1.000 tokens de ENTRADA, em CENTAVOS DE DÓLAR (aceita decimais; 0.2 = US$ 0,002 por 1k).',
    )
    ensureConfig(
      'ia_custo_1k_saida_centavos',
      '1.0',
      'Custo por 1.000 tokens de SAÍDA, em CENTAVOS DE DÓLAR (aceita decimais; 1.0 = US$ 0,01 por 1k).',
    )
    ensureConfig(
      'ia_teto_diario_usd',
      '5',
      'Teto diário de gasto com IA real, em DÓLARES. Ao atingir, o Raio-X usa a análise simulada.',
    )

    // (7) limite de Raio-X gratuitos por conta
    ensureConfig(
      'raio_x_gratuitos_por_conta',
      '2',
      'Quantidade de Raio-X gratuitos por conta. Ao tentar o seguinte, a criação do job é recusada.',
    )

    // Contadores diários internos (o hook de jobs grava o valor real do dia)
    ensureConfig(
      'ia_gasto_dia_us_centavos',
      '0',
      'Contador interno: gasto do dia com IA, em centavos de dólar (gerado pelo processador de jobs).',
    )
    ensureConfig(
      'ia_gasto_dia_tokens',
      '0',
      'Contador interno: tokens de IA consumidos no dia (gerado pelo processador de jobs).',
    )

    // (5) telemetria por análise na coleção raio_x
    var rx = app.findCollectionByNameOrId('raio_x')
    if (!rx.fields.getByName('modelo')) {
      rx.fields.add(new TextField({ name: 'modelo' }))
    }
    if (!rx.fields.getByName('tokens_in')) {
      rx.fields.add(new NumberField({ name: 'tokens_in', onlyInt: true, min: 0 }))
    }
    if (!rx.fields.getByName('tokens_out')) {
      rx.fields.add(new NumberField({ name: 'tokens_out', onlyInt: true, min: 0 }))
    }
    if (!rx.fields.getByName('caracteres_analisados')) {
      rx.fields.add(new NumberField({ name: 'caracteres_analisados', onlyInt: true, min: 0 }))
    }
    app.save(rx)

    // (8) o autor só vê os próprios Raio-X (admin mantém; editor sai da lista)
    var rx2 = app.findCollectionByNameOrId('raio_x')
    rx2.listRule =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin')"
    rx2.viewRule =
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin')"
    app.save(rx2)

    // (6) e-mail confirmado é exigido para criar obra, questionário e arquivo.
    // A regra anterior é preservada dentro do novo parêntese (defesa em
    // profundidade + menos surpresa para quem já usava o painel como admin).
    function exigirVerificacao(nomeColecao, regraAtual) {
      var col = app.findCollectionByNameOrId(nomeColecao)
      var semVerificado = "@request.auth.id != '' && @request.auth.verified = true"
      if (regraAtual && String(regraAtual).indexOf('@request.auth.verified') === -1) {
        col.createRule = semVerificado + ' && (' + regraAtual + ')'
      } else {
        col.createRule = semVerificado
      }
      app.save(col)
    }
    exigirVerificacao('obras', "@request.auth.id != ''")
    exigirVerificacao(
      'questionarios',
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin')",
    )
    exigirVerificacao(
      'arquivos',
      "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')",
    )
  },
  (app) => {
    // down: volta as regras de leitura de raio_x e as createRules sem o
    // requisito de verificação. Não remove campos nem configs de seed (sem
    // destruição de dados em cópias já em uso).
    try {
      var rx = app.findCollectionByNameOrId('raio_x')
      rx.listRule =
        "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
      rx.viewRule = rx.listRule
      app.save(rx)
    } catch (_) {}
    try {
      var obras = app.findCollectionByNameOrId('obras')
      obras.createRule = "@request.auth.id != ''"
      app.save(obras)
    } catch (_) {}
    try {
      var q = app.findCollectionByNameOrId('questionarios')
      q.createRule =
        "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin')"
      app.save(q)
    } catch (_) {}
    try {
      var a = app.findCollectionByNameOrId('arquivos')
      a.createRule =
        "@request.auth.id != '' && (obra.autor_id = @request.auth.id || obra.autor.usuario = @request.auth.id || @request.auth.role = 'admin' || @request.auth.role = 'editor')"
      app.save(a)
    } catch (_) {}
  },
)
