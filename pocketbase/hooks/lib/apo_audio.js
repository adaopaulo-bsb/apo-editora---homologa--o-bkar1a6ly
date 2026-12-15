// Planejamento puro, sem rede. Original fica intacto; apenas espaço externo
// é omitido na requisição narrada, como no laboratório 1.2.1.
var MAX = 3000
var BUDGET = 7000
var length = function (s) {
  return Array.from(s).length
}
function buildPlan(source, tags) {
  if (typeof source !== 'string' || !source.trim() || length(source) > 7000)
    throw new Error('Informe até 7.000 caracteres de texto original.')
  if (typeof tags !== 'string' || length(tags) > 6000)
    throw new Error('Direção artística inválida.')
  // Preserva inclusive separadores e espaços na reconstrução.
  var partes = source.split(/((?:\r?\n)[\t]*(?:\r?\n)(?:[\t]*\r?\n)*)/)
  var blocos = []
  for (var i = 0; i < partes.length; i += 2) {
    if (partes[i] && partes[i].trim()) blocos.push(partes[i])
  }
  var tagsPorBloco = tags === '' ? [] : tags.split(/\r?\n/)
  if (tagsPorBloco.length > blocos.length)
    throw new Error('Use no máximo uma linha de tags por bloco; linhas vazias são permitidas.')
  var items = []
  for (var j = 0; j < blocos.length; j++) {
    var bruto = blocos[j]
    var direction = (tagsPorBloco[j] || '').trim()
    if (direction && !/^(?:\[[^\[\]\r\n]{1,200}\][\t]*)+$/.test(direction))
      throw new Error('Use somente Audio Tags entre colchetes na linha ' + (j + 1) + '.')
    var plain = bruto.trim()
    // Colchetes já presentes na obra exigem revisão manual para não serem confundidos com tags.
    if (/\[[^\]\[]*\]/.test(plain))
      throw new Error('O original contém colchetes. Revise o trecho antes de usar Audio Tags.')
    var text = direction ? direction + '\n' + plain : plain
    var previous_text = j ? blocos[j - 1].trim() : ''
    var next_text = j + 1 < blocos.length ? blocos[j + 1].trim() : ''
    if (length(text) > MAX || length(previous_text) > MAX || length(next_text) > MAX)
      throw new Error('Bloco ' + (j + 1) + ' excede 3.000 caracteres. Separe em unidades menores.')
    items.push({
      id: String(j + 1),
      text: text,
      previous_text: previous_text,
      next_text: next_text,
      original: plain,
      tags: direction,
      reserve: length(text) + length(previous_text) + length(next_text),
    })
  }
  var reserve = 0
  for (var k = 0; k < items.length; k++) reserve += items[k].reserve
  if (!items.length || reserve > BUDGET)
    throw new Error('Reserva acima de 7.000 créditos. Divida o roteiro em lotes menores.')
  return {
    version: 'apo-audiolivros-1',
    model: 'eleven_v4',
    language: 'pt',
    stability: 0.5,
    similarity: 0.75,
    seed: 20261209,
    source: source,
    pieces: partes,
    items: items,
    reserve: reserve,
    simulation: true,
  }
}
module.exports = { buildPlan: buildPlan }
