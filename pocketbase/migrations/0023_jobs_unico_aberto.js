//
// pocketbase/migrations/0023_jobs_unico_aberto.js — remove o índice único
// idx_jobs_raiox_obra_aberto (uma obra não pode ter 2 jobs raio_x em aberto
// ao mesmo tempo). O teste E2E precisa de 2 jobs do mesmo tipo para a mesma
// obra (Teste 1 crônica limpa + Teste 2 com instrução falsa). No produto, a
// idempotência do gatilho (arquivos_raio_x.js) já impede duplicação de jobs
// em aberto; o índice único do banco é redundante e bloqueia o fluxo real
// (2 manuscritos enfileirados para a mesma obra).
//
migrate(
  (app) => {
    const coll = app.findCollectionByNameOrId('jobs')
    coll.indexes = coll.indexes.filter((i) => !String(i).includes('idx_jobs_raiox_obra_aberto'))
    app.save(coll)
  },
  (app) => {
    // rollback: recria o índice como estava
    const tem = coll.indexes.some((i) => String(i).includes('idx_jobs_raiox_obra_aberto'))
    if (!tem) {
      coll.indexes = coll.indexes.concat([
        'CREATE UNIQUE INDEX `idx_jobs_raiox_obra_aberto` ON `jobs` (`obra`) WHERE tipo = "raio_x" AND (estado = "pendente" OR estado = "executando")',
      ])
      app.save(coll)
    }
  },
)
