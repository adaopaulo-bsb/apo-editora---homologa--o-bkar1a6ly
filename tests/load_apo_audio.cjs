const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const file = path.resolve(__dirname, '../pocketbase/hooks/lib/apo_audio.js')
const mod = {exports: {}}
vm.runInThisContext('(function(module, exports) {\n' + fs.readFileSync(file, 'utf8') + '\n})', {filename: file})(mod, mod.exports)
module.exports = mod.exports
