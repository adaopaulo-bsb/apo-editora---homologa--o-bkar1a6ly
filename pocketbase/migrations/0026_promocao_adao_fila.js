//
// 0026_promocao_adao_fila.js — Fase 6 / produção.
//
// Semeia a chave de promoção do ADÃO (adaopaulo@gmail.com) na fila usada pelo
// hook promocao_editor.js (cron apoPromocaoEditor). Ele NÃO é promovido agora
// (decisão do admin: vai se cadastrar pelo app); a chave fica pendente e o
// cron promo-lo (role=editor, verified=true + auditoria) no primeiro ciclo
// após o cadastro — mecanismo idempotente, sem automação nova e sem nome
// fixado em lógica além da fila de config.
//
// Idempotente: só grava se a chave ainda não existir.
//
migrate(
  (app) => {
    var CHAVE = 'promover_para_editor:adaopaulo@gmail.com'
    var jaExiste = false
    try {
      jaExiste = !!app.findFirstRecordByFilter('config', "chave = '" + CHAVE + "'")
    } catch (_) {}
    if (jaExiste) return

    var rec = new Record(app.findCollectionByNameOrId('config'))
    rec.set('chave', CHAVE)
    rec.set(
      'valor',
      JSON.stringify({
        verificado: true,
        por: 'decisão do admin (chat, rodada 2026-12-02): aguardar cadastro pelo app',
      }),
    )
    rec.set(
      'descricao',
      'Fila de promoção a editor (promocao_editor.js) — pendente até o cadastro.',
    )
    app.save(rec)
  },
  (app) => {
    // Reversão: remove a chave de fila do Adão, se existir.
    try {
      var rec = app.findFirstRecordByFilter(
        'config',
        "chave = 'promover_para_editor:adaopaulo@gmail.com'",
      )
      if (rec) app.delete(rec)
    } catch (_) {}
  },
)
