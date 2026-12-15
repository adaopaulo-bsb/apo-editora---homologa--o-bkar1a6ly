const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const crypto = require('node:crypto')
const {buildPlan} = require('./load_apo_audio.cjs')
const original = '  Primeira frase.\r\n\r\nSegunda, com emoção.\n\nTerceira.  '
test('preserva original e separadores; direção não muda o texto', () => {
  const p = buildPlan(original, '[softly]\n\n[hopeful]')
  assert.equal(p.source, original)
  assert.equal(p.pieces.join(''), original)
  assert.equal(p.items[0].text, '[softly]\nPrimeira frase.')
  assert.equal(p.items[1].text, 'Segunda, com emoção.')
  assert.equal(p.items[0].next_text, p.items[1].original)
  assert.equal(p.items[2].previous_text, p.items[1].original)
  assert.equal(p.reserve, p.items.reduce((s,i)=>s+i.reserve,0))
})
test('valida tags, tamanho, vazio, colchetes e orçamento total', () => {
  for (const [s,t] of [['',''],['texto','reescreva'],['texto','[softly]\n[more]'],['x'.repeat(3001),''],['texto [sic]',''],['a'.repeat(2000)+'\n\n'+'b'.repeat(2000),'']])
    assert.throws(()=>buildPlan(s,t))
})
test('unicode contado como no Python', () => {
  const p = buildPlan('Olá 😀','')
  assert.equal(p.reserve, 5)
})
const hooks = {}, routes = {}
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../pocketbase/hooks/apo_audiolivros.js'),'utf8'), {
  onRecordCreateRequest: (f,n)=>hooks[n]=f, routerAdd: (_,p,f)=>routes[p]=f, onRecordAfterCreateSuccess: (f,n)=>hooks['after:'+n]=f,
  ForbiddenError: Error, BadRequestError: Error,
  $security: {sha256:s=>crypto.createHash('sha256').update(s).digest('hex')}
})
function record(data) {
  return {data, getString:k=>String(data[k]??''), getBool:k=>data[k]===true,set:(k,v)=>{data[k]=v}}
}
const auth = (id,role,verified=true)=>({id,getString:()=>role,getBool:()=>verified})
test('roteiro exige editor, direitos e sobrescreve reserva e autor forjados', () => {
  const hook=hooks.apo_audio_roteiros
  const rec=record({texto_original:'Olá.',tags:'[softly]',reserva:0,editor:'forjado',direitos_confirmados:true})
  let next=0
  assert.throws(()=>hook({auth:auth('a','autor'),record:rec,next:()=>next++}))
  assert.throws(()=>hook({auth:auth('e','editor',false),record:rec,next:()=>next++}))
  hook({auth:auth('e','editor'),record:rec,next:()=>next++})
  assert.equal(next,1); assert.equal(rec.data.editor,'e'); assert.ok(rec.data.reserva>0)
  assert.equal(rec.data.fingerprint.length,64)
  assert.throws(()=>hook({auth:auth('e','editor'),record:record({direitos_confirmados:false})}))
})
test('entrega não aceita aprovação forjada ou roteiro de outra obra', () => {
  const hook=hooks.apo_audio_entregas
  const rec=record({chave_envio:'a'.repeat(36),roteiro:'p',obra:'o',status:'aprovada',comentario_autor:'falso',direitos_confirmados:true,revisao_confirmada:true})
  assert.throws(()=>hook({auth:auth('e','editor'),record:rec,app:{findRecordById:()=>record({obra:'outra'})}}))
  hook({auth:auth('e','editor'),record:rec,app:{findRecordById:()=>record({obra:'o'})},next:()=>{}})
  assert.equal(rec.data.status,'aguardando_autor'); assert.equal(rec.data.comentario_autor,'')
})
test('resposta exclusivamente do autor e uma vez por versão', () => {
  const route=routes['/backend/v1/audiolivros/{id}/responder']
  const delivery=record({obra:'o',status:'aguardando_autor'})
  let saves=0
  const tx={findRecordById:(col)=>col==='obras'?record({autor_id:'a'}):delivery,save:()=>saves++}
  const invoke=(id,decisao,comentario='')=>route({auth:auth(id,'autor'),requestInfo:()=>({body:{decisao,comentario}}),
    request:{pathValue:()=> 'd'},app:{runInTransaction:f=>f(tx)},json:(code)=>code})
  assert.equal(invoke('outro','aprovar'),404)
  assert.equal(invoke('a','ajustes'),400)
  assert.equal(invoke('a','aprovar'),200)
  assert.equal(invoke('a','ajustes','teste'),409)
  assert.equal(saves,1); assert.equal(delivery.data.status,'aprovada')
})
test('migração protege o MP3, mantém roteiro privado e bloqueia update direto', () => {
  const cols=[]
  class Collection {constructor(v){Object.assign(this,v);this.id=v.name}}
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../pocketbase/migrations/0035_apo_audiolivros.js'),'utf8'),{
    Collection,migrate:(up)=>up({findCollectionByNameOrId:n=>{if(n.startsWith('apo_audio_')) throw Error('não existe');return {id:n}},save:c=>cols.push(c)})
  })
  assert.equal(cols.length,2)
  assert.equal(cols[0].viewRule.includes('obra.autor'),false)
  assert.equal(cols[1].fields.find(f=>f.name==='arquivo').protected,true)
  assert.equal(cols[1].updateRule,null)
  assert.equal(cols[1].viewRule.includes('obra.autor_id'),true)
})
test('0036 reforça regras e acrescenta chave de envio sem apagar acervo', () => {
  const changes=[]
  const cols = ['apo_audio_roteiros','apo_audio_entregas'].map(name=>({
    name, fields:{getByName:()=>null,add:f=>changes.push(f)}, addIndex:(...args)=>changes.push(args)
  }))
  class TextField {constructor(v){Object.assign(this,v)}}
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../pocketbase/migrations/0036_apo_audio_seguranca.js'),'utf8'),{
    TextField,migrate:up=>up({findCollectionByNameOrId:n=>cols.find(c=>c.name===n),save:()=>{}})
  })
  assert.ok(cols.every(c=>c.createRule.includes('@request.auth.verified = true')))
  assert.equal(changes[0].name,'chave_envio')
  assert.ok(changes.some(c=>Array.isArray(c) && c[0]==='idx_apo_audio_envio_unico' && c[1]===true))
  assert.ok(changes.some(c=>Array.isArray(c) && c[0]==='idx_apo_audio_roteiro_unico' && c[1]===true))
})
test('aviso pós-commit resolve autor sem expor o conteúdo e não envia e-mail por padrão', () => {
  let after, notices=[], next=0
  class Record {
    constructor(){this.values={}}
    set(k,v){this.values[k]=v}
  }
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../pocketbase/hooks/apo_audiolivros.js'),'utf8'),{
    Record, onRecordCreateRequest:()=>{},routerAdd:()=>{},onRecordAfterCreateSuccess:f=>after=f,
    $os:{getenv:()=>''},console
  })
  const app={findRecordById:(c)=>c==='obras'?record({autor:'perfil'}):record({usuario:'autor'}),
    findCollectionByNameOrId:()=>({}),save:r=>notices.push(r.values),
    newMailClient:()=>{throw Error('E-mail não permitido')}}
  after({app,record:record({obra:'o',status:'aguardando_autor',titulo:'SEGREDO'}),next:()=>next++})
  assert.equal(notices.length,1)
  assert.equal(notices[0].destinatario,'autor')
  assert.ok(!JSON.stringify(notices).includes('SEGREDO'))
  assert.equal(next,1)
})

test('homologação preserva dois nomes históricos sem recriação de coleções', () => {
  const db = { obras: {id:'obras'}, _pb_users_auth_: {id:'users'} }
  let saves=0
  class Collection {constructor(v){Object.assign(this,v);this.id=v.name}}
  const app={findCollectionByNameOrId:n=>{if(!db[n])throw Error('ausente');return db[n]},save:c=>{saves++;db[c.name]=c}}
  for (const name of ['0034a_0035_apo_audiolivros.js','0035_apo_audiolivros.js']) {
    vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../pocketbase/migrations',name),'utf8'),{Collection,migrate:up=>up(app)})
  }
  assert.equal(saves,2)
})
test('homologação desabilita efeitos externos e mantém configuração própria', () => {
  const audio = fs.readFileSync(path.resolve(__dirname,'../pocketbase/hooks/apo_audiolivros.js'),'utf8')
  const avisos = fs.readFileSync(path.resolve(__dirname,'../pocketbase/hooks/avisos_autor.js'),'utf8')
  const jobs = fs.readFileSync(path.resolve(__dirname,'../pocketbase/hooks/jobs_processor.js'),'utf8')
  assert.ok(!audio.includes('newMailClient'))
  assert.ok(!/\brequire\s*\(/.test(audio))
  assert.ok(!fs.existsSync(path.resolve(__dirname,'../pocketbase/hooks/lib/apo_audio.js')))
  assert.ok(!avisos.includes('newMailClient'))
  assert.ok(!avisos.includes('apo_audio_entregas'))
  assert.ok(jobs.includes('return true // Exclusivamente homologação'))
  assert.ok(!fs.existsSync(path.resolve(__dirname,'../pocketbase/hooks/package.json')))
  const env=fs.readFileSync(path.resolve(__dirname,'../.env'),'utf8')
  assert.ok(env.includes('plano-da-apo-editora-copy-e9170.shrd01.internal.goskip.dev'))
  assert.ok(!env.includes('plano-da-apo-editora-ee99c.shrd01.internal.goskip.dev'))
})

// Regressão do POST 400 "Invalid module" no Skip: 3 unidades, tags por bloco,
// sem globals require/__hooks nem módulo auxiliar; valida o JSON salvo.
test('criar roteiro de três blocos sem carregador de módulos', () => {
  const rec = record({texto_original: original, tags:'[softly]\n\n[hopeful]', direitos_confirmados: true})
  let next = 0
  hooks.apo_audio_roteiros({auth:auth('editor','editor'),record:rec,next:()=>next++})
  const saved = JSON.parse(rec.data.roteiro_json)
  assert.equal(next,1)
  assert.equal(saved.items.length,3)
  assert.equal(saved.pieces.join(''),original)
  assert.equal(saved.simulation,true)
  assert.equal(rec.data.reserva,saved.reserve)
  assert.deepEqual(saved,buildPlan(original,rec.data.tags))
})
