// Executa a implementação efetivamente implantada, sem resolver módulos no JSVM.
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const crypto = require('node:crypto')
const source = fs.readFileSync(path.resolve(__dirname, '../pocketbase/hooks/apo_audiolivros.js'), 'utf8')
let create
vm.runInNewContext(source, {
  onRecordCreateRequest: (f, name) => { if (name === 'apo_audio_roteiros') create = f },
  routerAdd: () => {}, onRecordAfterCreateSuccess: () => {},
  ForbiddenError: Error, BadRequestError: Error,
  $security: { sha256: s => crypto.createHash('sha256').update(s).digest('hex') },
})
function buildPlan(texto_original, tags) {
  const data = {texto_original, tags, direitos_confirmados: true}
  const record = {
    getString: k => String(data[k] ?? ''), getBool: k => data[k] === true,
    set: (k, v) => { data[k] = v },
  }
  let next = 0
  create({auth: {id: 'fixture', getString: () => 'editor', getBool: () => true}, record, next: () => next++})
  if (next !== 1) throw new Error('Hook não persistiria o roteiro.')
  return JSON.parse(data.roteiro_json)
}
module.exports = {buildPlan}
