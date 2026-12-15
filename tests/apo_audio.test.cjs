/**
 * Testes do planejador de roteiro APO Audiolivros (PR 57, revisão aplicada).
 * Execução: node --test tests/apo_audio.test.cjs
 * Cobertura exigida pela homologação:
 *   - criação e armazenamento do roteiro simulado (simulation: true sempre);
 *   - preservação do texto original e das Audio Tags;
 *   - estimativa de créditos (reserva) e bloqueio acima do orçamento;
 *   - prevenção de duplicidade de gravação (fingerprint determinístico);
 *   - rejeição de Audio Tags malformadas e de colchetes no original.
 * Puro, sem rede: NÃO chama a ElevenLabs.
 */
const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const { buildPlan } = require(path.join(__dirname, '..', 'pocketbase', 'hooks', 'lib', 'apo_audio.js'))

const TEXTO = 'Primeiro parágrafo da obra.\n\nSegundo parágrafo, com a fala do narrador.'
const TAGS = '[pausado]\n[energia alta]'

test('roteiro simulado é criado com simulation: true e model eleven_v4', () => {
  const plano = buildPlan(TEXTO, TAGS)
  assert.equal(plano.simulation, true)
  assert.equal(plano.model, 'eleven_v4')
  assert.equal(plano.language, 'pt')
  assert.ok(Array.isArray(plano.items) && plano.items.length === 2)
})

test('texto original preservado integralmente (sem truncar)', () => {
  const plano = buildPlan(TEXTO, TAGS)
  assert.equal(plano.source, TEXTO)
  assert.equal(plano.items[0].original, 'Primeiro parágrafo da obra.')
  assert.equal(plano.items[1].original, 'Segundo parágrafo, com a fala do narrador.')
})

test('Audio Tags preservadas por bloco, prefixadas ao texto narrado', () => {
  const plano = buildPlan(TEXTO, TAGS)
  assert.equal(plano.items[0].tags, '[pausado]')
  assert.ok(plano.items[0].text.startsWith('[pausado]\nPrimeiro'))
  assert.equal(plano.items[1].tags, '[energia alta]')
})

test('reserva estima créditos e bloqueia acima de 7.000', () => {
  const plano = buildPlan(TEXTO, TAGS)
  const esperado =
    Array.from('[pausado]\nPrimeiro parágrafo da obra.').length +
    Array.from('Segundo parágrafo, com a fala do narrador.').length
  assert.equal(plano.reserve, esperado)
  assert.ok(plano.reserve > 0 && plano.reserve <= 7000)
  assert.throws(() => buildPlan('x'.repeat(3001), ''), /3\.000/)
})

test('fingerprint é determinístico — base da prevenção de duplicidade', () => {
  const a = buildPlan(TEXTO, TAGS)
  const b = buildPlan(TEXTO, TAGS)
  const crypto = require('node:crypto')
  const fp = (plano) => crypto.createHash('sha256').update(JSON.stringify(plano)).digest('hex')
  assert.equal(fp(a), fp(b))
  const c = buildPlan(TEXTO + ' Diferente.', TAGS)
  assert.notEqual(fp(a), fp(c))
})

test('rejeita Audio Tags fora do formato e colchetes no original', () => {
  assert.throws(() => buildPlan(TEXTO, 'narrou calmo'), /Audio Tags/)
  assert.throws(() => buildPlan('[nota do autor] texto', ''), /colchetes/)
  assert.throws(() => buildPlan(TEXTO, '[ok]\n[ok]\n[ok]'), /uma linha de tags por bloco/)
})

test('sem rede: nenhuma URL externa na lib de planejamento', () => {
  const fs = require('node:fs')
  const src = fs.readFileSync(
    path.join(__dirname, '..', 'pocketbase', 'hooks', 'lib', 'apo_audio.js'),
    'utf8',
  )
  assert.ok(!/(https?:\/\/|fetch\(|XMLHttpRequest|axios)/.test(src))
})
