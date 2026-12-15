# APO Audiolivros (PR 57, aplicada em homologação)

Fluxo: editor cria ROTEIRO (planejado localmente, `simulation: true` sempre —
NENHUMA chamada à ElevenLabs neste projeto) e depois a ENTREGA de áudio
(MP3 até 25 MB, campo protegido com token temporário). O autor responde em
`/minha-area`: `aprovar` ou `pedir ajustes` (comentário obrigatório).

## Coleções (migração 0035)

- `apo_audio_roteiros`: obra, editor, titulo, texto_original (≤7000), tags
  (Audio Tags, uma linha por bloco), direitos_confirmados, roteiro_json,
  reserva (créditos estimados), fingerprint (hash do plano — base da
  prevenção de duplicidade). update/delete: null (imutável via CRUD).
- `apo_audio_entregas`: obra, roteiro (opcional), editor, titulo, arquivo
  (MP3 protegido), direitos_confirmados, revisao_confirmada,
  status (aguardando_autor → aprovada | ajustes_pedidos), comentario_autor,
  respondida_em. update/delete: null.
- Regras: leitura = staff ou autor da obra; criação = staff com e-mail
  verificado (`@request.auth.verified = true`); relações com
  `cascadeDelete: false` (proteção do acervo).

## Backend

- `pocketbase/hooks/apo_audiolivros.js`: validação e gravação
  (`onRecordCreateRequest` COM `e.next()`), rota
  `POST /backend/v1/audiolivros/{id}/responder` (só o autor da obra,
  `$requireAuth`, erro padronizado e auditoria sem conteúdo privado).
- `pocketbase/hooks/lib/apo_audio.js`: planejador puro, sem rede.
- `pocketbase/hooks/avisos_autor.js`: estendido à `apo_audio_entregas` —
  notificação no sistema + e-mail curto "Seu áudio está pronto" ao AUTOR
  (sem conteúdo privado em e-mail nem em logs); editores recebem
  notificação ao responderem.

## Frontend

- `src/components/ApoAudio.tsx`: painel (editor cria roteiro/entrega; autor
  reproduz, aprova ou pede ajustes). Integrado em `EditorObra.tsx` e
  `ObraAutor.tsx`.

## Ferramentas e testes

- `tools/apo-audiolivros/*.ps1` — ponte Windows; NÃO EXECUTAR (condição da
  homologação). Aqui só a documentação do protocolo.
- `tests/apo_audio.test.cjs` — `node --test tests/apo_audio.test.cjs`.

## Limitações desta homologação

- Preview e produção apontam para a MESMA instância PocketBase (verificado
  por db_show_schema/db_query nos dois ambientes): as coleções existem nos
  dois. A migração é aditiva e vazia — nada existente foi alterado.
- Dados de teste NÃO foram criados no banco (escrever no preview escreveria
  em produção). Testes executados: `node --test` (planejador, fingerprint,
  sem rede) e QA integral (lint, typecheck, build).
