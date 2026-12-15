// Planejamento puro, sem rede. Original fica intacto; apenas espaço externo
// é omitido na requisição narrada, como no laboratório 1.2.1.
const MAX = 3000
const BUDGET = 7000
const length = (s) => Array.from(s).length
function buildPlan(source, tags) {
  if (typeof source !== 'string' || !source.trim() || length(source) > 7000)
    throw new Error('Informe até 7.000 caracteres de texto original.')
  if (typeof tags !== 'string' || length(tags) > 6000)
    throw new Error('Direção artística inválida.')
  // Preserva inclusive separadores e espaços na reconstrução.
  const pieces = source.split(/((?:\r?\n)[ \t]*(?:\r?\n)(?:[ \t]*\r?\n)*)/)
  const blocks = pieces.filter((_, i) => i % 2 === 0).filter((s) => s.trim())
  const tagsByBlock = tags === '' ? [] : tags.split(/\r?\n/)
  if (tagsByBlock.length > blocks.length)
    throw new Error('Use no máximo uma linha de tags por bloco; linhas vazias são permitidas.')
  // Não aceitar texto narrável fora das tags nesta camada.
  const items = blocks.map((raw, i) => {
    const direction = (tagsByBlock[i] || '').trim()
    if (direction && !/^(?:\[[^\[\]\r\n]{1,200}\][ \t]*)+$/.test(direction))
      throw new Error('Use somente Audio Tags entre colchetes na linha ' + (i + 1) + '.')
    const plain = raw.trim()
    // Colchetes já presentes na obra exigem revisão manual para não serem confundidos com tags.
    if (/\[[^\]]*\]/.test(plain))
      throw new Error('O original contém colchetes. Revise o trecho antes de usar Audio Tags.')
    const text = direction ? direction + '\n' + plain : plain
    const previous_text = i ? blocks[i - 1].trim() : ''
    const next_text = i + 1 < blocks.length ? blocks[i + 1].trim() : ''
    if ([text, previous_text, next_text].some((s) => length(s) > MAX))
      throw new Error('Bloco ' + (i + 1) + ' excede 3.000 caracteres. Separe em unidades menores.')
    return {
      id: String(i + 1),
      text,
      previous_text,
      next_text,
      original: plain,
      tags: direction,
      reserve: length(text) + length(previous_text) + length(next_text),
    }
  })
  const reserve = items.reduce((n, i) => n + i.reserve, 0)
  if (!items.length || reserve > BUDGET)
    throw new Error('Reserva acima de 7.000 créditos. Divida o roteiro em lotes menores.')
  return {
    version: 'apo-audiolivros-1',
    model: 'eleven_v4',
    language: 'pt',
    stability: 0.5,
    similarity: 0.75,
    seed: 20261209,
    source,
    pieces,
    items,
    reserve,
    simulation: true,
  }
}
module.exports = { buildPlan }
