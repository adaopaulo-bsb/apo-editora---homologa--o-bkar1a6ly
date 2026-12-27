import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const deps = process.env.APO_AUDIT_DEPS
assert.ok(deps, 'Instalar playwright em pasta isolada e informar APO_AUDIT_DEPS.')
const requireAudit = createRequire(join(deps, 'package.json'))
const { chromium } = requireAudit('playwright')
const base = process.env.APO_AUDIT_URL ?? 'http://127.0.0.1:4173'
assert.equal(new URL(base).hostname, '127.0.0.1', 'Testar apenas preview local, nunca produção.')
const browser = await chromium.launch()


// Dados 100% sintéticos. Nenhuma solicitação é encaminhada a um servidor PocketBase.
const date = '2026-01-01 12:00:00.000Z'
const workId = 'testeficticio01'
const work = { id:workId, titulo:'Obra fictícia de auditoria', genero:'Crônicas', estado:'parecer',
  created:date, updated:date, collectionId:'obras_teste', collectionName:'obras',
  autor_id:'autor_teste', expand:{autor_id:{name:'Autor fictício',email:'autor@example.invalid'}} }
const delivery = { id:'entregaficticia', obra:workId, titulo:'Entrega fictícia', arquivo:'exemplo.pdf',
  collectionId:'entregas_teste',collectionName:'entregas',status:'aguardando_autor',precisa_aprovacao:true,created:date }
const sampleResult = { id:'resultado_teste',obra:workId,created:date,resultado:{nota:7,resumo:'Texto exclusivamente de teste.',pontos_fortes:['Ponto de teste'],ajustes:['Ajuste de teste'],antes_depois:{antes:'Antes',depois:'Depois',motivo:'Motivo de teste'}} }
const audioEntrega = { id:'audioficticio01', obra:workId, titulo:'Capítulo fictício 01', arquivo:'teste.mp3',
  collectionId:'audio_teste',collectionName:'apo_audio_entregas',status:'aguardando_autor',created:date }
const audioEntrega2 = {...audioEntrega,id:'audioficticio02',titulo:'Capítulo fictício 02'}
const roteiroAudio = {id:'roteiroficticio01',obra:workId,titulo:'Roteiro fictício',roteiro_json:'{"blocos":[]}',reserva:500,created:date}
const quoteCatalog = [{id:'parecer-teste',codigo:'parecer_ate_60k',nome:'Parecer editorial',unidade:'fixo',cotacao:false,min:35000,max:55000,prazoMin:3,prazoMax:5},
  {id:'audio-teste',codigo:'audiolivro',nome:'Produção de audiolivro',unidade:'fixo',cotacao:true,min:null,max:null,prazoMin:0,prazoMax:0}]
const quoteContext = {palavras:100,caracteres:600,paginas:0,medicaoAutomatica:true,nota:7,raioX:sampleResult.id,contratados:[],nivelSugerido:2}
const dataset = { apo_audio_entregas:[audioEntrega,audioEntrega2], apo_audio_roteiros:[roteiroAudio], obras:[work], entregas:[delivery], raio_x:[sampleResult], recados:[{id:'recado_teste',obra:workId,texto:'Recado fictício',created:date}], config:[{id:'config_teste',valor:'10',chave:'raio_x_gratuitos_por_conta'}], pedidos:[], arquivos:[] }

async function mockAuthContext(role, viewport, used = 0) {
  const ctx = await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block'})
  const record = {id:'usuarioficticio',collectionId:'users_teste',collectionName:'users',name:'Pessoa fictícia',email:'teste@example.invalid',verified:true,role}
  const token = Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600,id:record.id,type:'auth'})).toString('base64url')+'.ficticio'
  await ctx.addInitScript(({origin,auth}) => {
    if (location.origin === origin) localStorage.setItem('pocketbase_auth', JSON.stringify(auth))
  }, {origin:new URL(base).origin,auth:{token,record}})
  await ctx.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === new URL(base).origin) return route.continue()
    // Responder apenas no navegador, sem enviar nenhuma requisição para fora.
    if (url.origin !== 'http://127.0.0.1:8090') return route.abort()
    const cors = {'access-control-allow-origin':new URL(base).origin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'}
    if (request.method() === 'OPTIONS') return route.fulfill({status:204,headers:cors})
    // Token fictício exclusivamente na interceptação local; não é uma operação real nem grava dados.
    if (url.pathname === '/api/files/token' && request.method() === 'POST')
      return route.fulfill({status:200,headers:cors,json:{token:'token-ficticio'}})
    if (url.pathname === '/backend/v1/raio-x/cota' && request.method() === 'GET')
      return route.fulfill({status:200,headers:cors,json:{limite:2,usadas:used}})
    if (url.pathname === '/backend/v1/orcamentos/'+workId+'/acao' && request.method() === 'POST') {
      const data = request.postDataJSON()
      if (data.acao === 'contexto') return route.fulfill({status:200,headers:cors,json:{contexto:quoteContext,catalogo:quoteCatalog}})
      if (data.acao === 'simular' && role === 'autor') {
        const selected = quoteCatalog.filter(i=>data.servicos.includes(i.codigo.startsWith('parecer_')?'parecer':i.codigo))
        const items = selected.map(i=>({...i,quantidade:1,subtotalMin:i.min,subtotalMax:i.max}))
        return route.fulfill({status:200,headers:cors,json:{plano:{...quoteContext,laudas:1,paginas:0,exemplares:0,itens:items,minimo:items.reduce((n,i)=>n+(i.min||0),0),maximo:items.reduce((n,i)=>n+(i.max||0),0),abate:false,pendentes:items.filter(i=>i.cotacao).length}}})
      }
      // Não simular sucesso de ações que registram dados, nem fazer chamada externa.
      return route.fulfill({status:403,headers:cors,json:{message:'Escrita desabilitada em teste.'}})
    }
    if (request.method() !== 'GET') return route.fulfill({status:403,headers:cors,json:{message:'Escrita desabilitada em teste.'}})
    // Abertura com preload=none: nenhuma mídia real é fornecida.
    if (url.pathname.startsWith('/api/files/')) return route.fulfill({status:404,headers:cors})
    const match = url.pathname.match(/^\/api\/collections\/([^/]+)\/records(?:\/([^/]+))?$/)
    if (!match) return route.fulfill({status:404,headers:cors,json:{message:'Endpoint não simulado.'}})
    let records=dataset[match[1]]??[]
    // Raio-X do autor: simular nenhuma análise consumida no fluxo de envio.
    if (match[1]==='raio_x' && request.headers()['referer']?.includes('/raio-x')) records=[]
    const rec=records.find(x=>x.id===match[2])
    return route.fulfill({status:match[2]&&!rec?404:200,headers:cors,
      json: match[2] ? (rec??{message:'Registro fictício não encontrado.'}) : {page:1,perPage:500,totalItems:records.length,totalPages:1,items:records}})
  })
  return ctx
}


let states = 0
try {
  for (const viewport of [{width:1280,height:900},{width:320,height:700}]) {
    const ctx = await mockAuthContext('autor', viewport)
    const page = await ctx.newPage()
    const errors=[]
    page.on('pageerror', e=>errors.push(String(e)))
    await page.goto(base+'/minha-area/obra/'+workId,{waitUntil:'domcontentloaded'})
    const quote=page.getByRole('region',{name:'Orçamento comercial'})
    const calc=quote.getByRole('button',{name:'Calcular estimativa'})
    await calc.waitFor()
    assert.ok(await quote.getByRole('spinbutton',{name:'Caracteres com espaços'}).evaluate(el=>el.readOnly))
    await quote.getByRole('checkbox',{name:'Produção de audiolivro — sob cotação'}).check()
    await calc.focus()
    await page.keyboard.press('Enter')
    await quote.getByText('Estimativa preliminar — não é proposta de contratação',{exact:true}).waitFor()
    assert.match(await quote.innerText(),/Sob cotação/)
    await quote.getByRole('button',{name:'Solicitar validação do editor'}).waitFor()
    states++
    await page.goto(base+'/raio-x',{waitUntil:'domcontentloaded'})
    await page.locator('[aria-current="step"]').filter({hasText:'2.'}).waitFor()
    await page.getByRole('textbox',{name:/Título da obra/}).fill('Obra fictícia')
    await page.getByRole('button',{name:'Continuar',exact:true}).click()
    const step=page.locator('[aria-current="step"]').filter({hasText:'3.'})
    await step.waitFor()
    assert.ok(await step.evaluate(el=>document.activeElement===el))
    await page.getByRole('checkbox',{name:/Autorizo o uso do manuscrito.*simulada/}).waitFor()
    await page.locator('input[type=file]').setInputFiles({name:'teste.txt',mimeType:'text/plain',buffer:Buffer.from('Texto fictício.')})
    // Seletor real local; nenhum formulário de upload enviado.
    assert.equal(await page.locator('input[type=file]').evaluate(el=>el.files[0].name),'teste.txt')
    states++
    assert.deepEqual(errors,[])
    await ctx.close()
    const blocked=await mockAuthContext('autor',viewport,2)
    const p=await blocked.newPage()
    await p.goto(base+'/raio-x',{waitUntil:'domcontentloaded'})
    await p.getByText(/Você já usou seus 2 Raio-X gratuitos/).first().waitFor()
    states++
    await blocked.close()
    const staff=await mockAuthContext('editor',viewport)
    const editor=await staff.newPage()
    await editor.goto(base+'/editor/obra/'+workId,{waitUntil:'domcontentloaded'})
    await editor.getByRole('region',{name:'Orçamento comercial'}).getByText('Nenhuma solicitação de orçamento comercial nesta obra.').waitFor()
    states++
    await staff.close()
  }
} finally { await browser.close() }
console.log('PASS: '+states+' estados de navegador HML: cálculo, arquivo fictício, limite e tela editor; API integralmente interceptada.')
