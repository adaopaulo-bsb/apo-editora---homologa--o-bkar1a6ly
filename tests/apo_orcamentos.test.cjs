// Executa o motor real extraído da callback (sem duplicar algoritmo).
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const source=fs.readFileSync('pocketbase/hooks/apo_orcamentos.js','utf8')
const inicio=source.indexOf('  function calcular(')
const fim=source.indexOf('  function notificar(',inicio)
assert(inicio>=0&&fim>inicio)
const calc=vm.runInNewContext(`
  const MAX=1000000000
  const pareceres=['parecer_ate_60k','parecer_60k_120k','parecer_acima_120k']
  const preparos=['preparacao_nivel_1','preparacao_nivel_2','preparacao_nivel_3']
  const extras=['diagramacao','capa','isbn_ficha','impressao','posicionamento_lancamento','ilustracao','ebook_epub','audiolivro']
  const inteiro=(v,min,max)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max
  ${source.slice(inicio,fim)}
  calcular
`)
const linha=(codigo,unidade,min,max)=>({codigo,unidade,min,max,nome:codigo,id:codigo,cotacao:min===null,prazoMin:3,prazoMax:5})
const cat=[
  linha('parecer_ate_60k','fixo',35000,55000),linha('parecer_60k_120k','fixo',55000,80000),linha('parecer_acima_120k','fixo',80000,110000),
  linha('preparacao_nivel_1','lauda',1200,2200),linha('preparacao_nivel_2','lauda',1800,3200),linha('preparacao_nivel_3','lauda',3000,4800),
  linha('diagramacao','pagina',600,1200),linha('capa','fixo',60000,180000),linha('isbn_ficha','fixo',15000,22000),
  linha('impressao','exemplar',null,null),linha('ilustracao','fixo',null,null),
  linha('posicionamento_lancamento','fixo',null,null),linha('ebook_epub','fixo',null,null),linha('audiolivro','fixo',null,null)
]
const base={palavras:50000,caracteres:306000,paginas:160,exemplares:100}
const ctx={raioX:'ficticio',contratados:[]}
const calcular=(servicos,over={},context=ctx)=>calc({...base,...over,servicos},cat,context)
test('parecer, fronteiras de contagem de palavras',()=>{
 for(const [palavras,codigo] of [[60000,'parecer_ate_60k'],[60001,'parecer_60k_120k'],[120000,'parecer_60k_120k'],[120001,'parecer_acima_120k']])
  assert.equal(calcular(['parecer'],{palavras}).itens[0].codigo,codigo)
 assert.equal(calcular(['parecer']).minimo,35000)
})
test('níveis são alternativas; multiplicação por 170 laudas',()=>{
 for(const [nivel,min,max] of [[1,239000,429000],[2,341000,599000],[3,545000,871000]]){
  const p=calcular(['parecer','preparacao_nivel_'+nivel]);assert.equal(p.laudas,170);assert.equal(p.minimo,min);assert.equal(p.maximo,max)
 }
 assert.throws(()=>calcular(['preparacao_nivel_1','preparacao_nivel_2']))
})
test('pacote completo com abatimento do parecer e impressão sob cotação',()=>{
 const a=calcular(['parecer','preparacao_nivel_2','diagramacao','capa','isbn_ficha','impressao','ilustracao'])
 assert.equal(a.minimo,477000);assert.equal(a.maximo,938000);assert.equal(a.pendentes,2);assert.equal(a.abate,true)
 assert.equal(a.itens.find(i=>i.codigo==='impressao').quantidade,100)
})
test('lauda arredondada para cima, não derivada do trecho do Raio-X',()=>assert.equal(calcular(['preparacao_nivel_1'],{caracteres:1801}).laudas,2))
test('quantidades inválidas, seleção falsificada, duplicatas e ausência do Raio-X',()=>{
 for(const o of [{caracteres:-1},{caracteres:0},{caracteres:1.2},{caracteres:'1800'},{caracteres:1e15}])assert.throws(()=>calcular(['preparacao_nivel_1'],o))
 assert.throws(()=>calcular(['parecer'],{palavras:0}))
 assert.throws(()=>calcular(['diagramacao'],{paginas:0}))
 assert.throws(()=>calcular(['impressao'],{exemplares:0}))
 assert.throws(()=>calcular(['inventado']))
 assert.throws(()=>calcular(['capa','capa']))
 assert.throws(()=>calcular(['parecer'],{}, {raioX:'',contratados:[]}))
 assert.throws(()=>calcular(['parecer'],{}, {raioX:'r',contratados:['parecer_acima_120k']}))
 assert.throws(()=>calcular(['capa'],{}, {raioX:'r',contratados:['capa']}))
})
test('preço enviado por navegador é ignorado e itens sob cotação não são grátis',()=>{
 assert.equal(calcular(['capa'],{min:1,max:1,preco_centavos:1}).minimo,60000)
 const a=calcular(['ilustracao']);assert.equal(a.pendentes,1);assert.equal(a.itens[0].subtotalMin,null)
})

test('medição integral prevalece sobre extensão falsificada pelo navegador',()=>{
 const a=calcular(['parecer','preparacao_nivel_1'],{caracteres:1,palavras:1},{...ctx,medicaoAutomatica:true,caracteres:900001,palavras:140000})
 assert.equal(a.laudas,501);assert.equal(a.itens[0].codigo,'parecer_acima_120k')
})
test('extrator do job preserva texto integral antes do corte inclusive em simulação',()=>{
 const src=fs.readFileSync('pocketbase/hooks/jobs_processor.js','utf8')
 const a=src.indexOf('  function carregarTexto('), b=src.indexOf('  // Contagem de palavras',a)
 const inteiro='palavra '.repeat(50000)
 const arq={id:'manuscrito',getString:k=>({obra:'obra',tipo:'manuscrito',arquivo:'integral.docx'})[k]||''}
 const fn=vm.runInNewContext(`const LIMITE_CARACTERES_PADRAO=60000;const configValor=()=>'';const cortarPorCapitulo=(s,n)=>s.slice(0,n);const resumoErro=String;${src.slice(a,b)};carregarTexto`,{$documents:{toMarkdown:()=>({markdown:inteiro})}})
 const out=fn({findRecordById:()=>arq},{getString:()=>arq.id},'obra')
 assert.equal(out.textoCompleto.length,400000);assert.equal(out.texto.length,60000);assert.equal(out.arquivoId,arq.id)
 const etapa=src.slice(src.indexOf("if (etapa === 'analisar')"))
 assert.ok(etapa.indexOf('metrica.set(')<etapa.indexOf('if (modoSimulado(app))'))
})


test('TXT nativo: os dois caminhos leem o arquivo inteiro e fecham recursos; regressão após sincronização',()=>{
 const texto='Maré calma e céu azul.\n'.repeat(4000)
 const arq={id:'manuscrito',baseFilesPath:()=> 'arquivos/manuscrito',getString:k=>({obra:'obra',tipo:'manuscrito',arquivo:'integral.txt'})[k]||''}
 const obra={id:'obra'}
 for(const metodo of ['getReader','getFile']){
  let fechados=0, salvo=null
  const reader={close:()=>fechados++}
  const fsys={[metodo]:key=>{assert.equal(key,'arquivos/manuscrito/integral.txt');return reader},close:()=>fechados++}
  const app={newFilesystem:()=>fsys,findRecordById:()=>arq,findCollectionByNameOrId:()=>({}),save:r=>{salvo=r}}
  const globals={toString:r=>{assert.equal(r,reader);return texto},$documents:{toMarkdown:()=>{throw Error('TXT não deve usar conversor')}},Record:class{constructor(){this.values={}}set(k,v){this.values[k]=v}getInt(k){return this.values[k]||0}}}
  const js=fs.readFileSync('pocketbase/hooks/jobs_processor.js','utf8')
  const a=js.indexOf('  function carregarTexto('),b=js.indexOf('  // Contagem de palavras',a)
  const job=vm.runInNewContext(`const LIMITE_CARACTERES_PADRAO=60000;const configValor=()=>'';const cortarPorCapitulo=(s,n)=>s.slice(0,n);const resumoErro=String;${js.slice(a,b)};carregarTexto`,globals)
  const resultado=job(app,{getString:()=>arq.id},obra.id)
  assert.equal(resultado.textoCompleto,texto);assert.equal(resultado.texto.length,60000);assert.equal(fechados,2)
  const i=source.indexOf('  function dadosObra('),f=source.indexOf('  // Motor puro:',i)
  const dados=vm.runInNewContext(`const listar=(app,col)=>col==='arquivos'?[arq]:[]; ${source.slice(i,f)};dadosObra`,{...globals,arq})
  const ctx=dados(app,obra)
  assert.equal(ctx.medicaoAutomatica,true);assert.equal(ctx.caracteres,texto.length)
  assert.equal(salvo.values.laudas,Math.ceil(texto.length/1800));assert.equal(fechados,4)
 }
})

// Auditoria do catálogo vigente: todos os serviços, em cada nível alternativo.
test('todos os 14 códigos: nove precificados e cinco sob cotação',()=>{
 const cotacoes=['impressao','posicionamento_lancamento','ilustracao','ebook_epub','audiolivro']
 for(const codigo of cotacoes){
  const p=calcular([codigo]);assert.equal(p.pendentes,1);assert.equal(p.itens[0].subtotalMin,null);assert.equal(p.itens[0].subtotalMax,null)
 }
 for(const [nivel,min,max] of [[1,375000,768000],[2,477000,938000],[3,681000,1210000]]){
  const p=calcular(['parecer','preparacao_nivel_'+nivel,'diagramacao','capa','isbn_ficha',...cotacoes]);
  assert.equal(p.pendentes,5);assert.equal(p.minimo,min);assert.equal(p.maximo,max);assert.equal(p.abate,true);assert.equal(p.itens.length,10)
 }
})

// DOCX/PDF: contrato do conversor e falha segura; não substitui o conversor real do Skip.
test('DOCX/PDF: ambos os caminhos preservam a extensão e não inventam métricas se a conversão falhar',()=>{
 const texto=('O farol iluminava a margem do rio e a cidade descansava sob um ceu de estrelas.\n'.repeat(1000)).trimEnd()
 assert.equal(texto.length,79999)
 assert.equal(texto.split(/\s+/).length,16000)
 const js=fs.readFileSync('pocketbase/hooks/jobs_processor.js','utf8')
 const a=js.indexOf('  function carregarTexto('),b=js.indexOf('  // Contagem de palavras',a)
 const i=source.indexOf('  function dadosObra('),f=source.indexOf('  // Motor puro:',i)
 for(const ext of ['docx','pdf'])for(const modo of ['string','markdown','vazio','erro']){
  let salvo=null,chamadas=0
  const arq={id:'manuscrito',getString:k=>({obra:'obra',tipo:'manuscrito',arquivo:'integral.'+ext})[k]||''}
  const app={findRecordById:()=>arq,findCollectionByNameOrId:()=>({}),save:r=>{salvo=r},newFilesystem:()=>{throw Error('Não é TXT')}}
  const globals={arq,Record:class{constructor(){this.values={}}set(k,v){this.values[k]=v}getInt(k){return this.values[k]||0}},
   $documents:{toMarkdown:({record,field})=>{assert.equal(record,arq);assert.equal(field,'arquivo');chamadas++;if(modo==='erro')throw Error('conversor indisponível');return modo==='vazio'?{}:modo==='string'?texto:{markdown:texto}}}}
  const job=vm.runInNewContext(`const LIMITE_CARACTERES_PADRAO=60000;const configValor=()=>'';const cortarPorCapitulo=(s,n)=>s.slice(0,n);const resumoErro=String;${js.slice(a,b)};carregarTexto`,globals)
  const dados=vm.runInNewContext(`const listar=(app,col)=>col==='arquivos'?[arq]:[];${source.slice(i,f)};dadosObra`,globals)
  const res=job(app,{getString:()=>arq.id},'obra'),ctx=dados(app,{id:'obra'})
  assert.equal(chamadas,2)
  if(modo==='vazio'||modo==='erro'){
   assert.equal(ctx.medicaoAutomatica,false);assert.equal(ctx.caracteres,0);assert.equal(ctx.palavras,0);assert.equal(salvo,null)
   assert.ok(!res.textoCompleto);if(modo==='erro')assert.match(res.erro,/conversao_falhou/)
  }else{
   assert.equal(res.textoCompleto.length,79999);assert.equal(res.texto.length,60000);assert.equal(res.truncado,true)
   assert.equal(ctx.medicaoAutomatica,true);assert.equal(ctx.caracteres,79999);assert.equal(ctx.palavras,16000)
   assert.equal(salvo.values.laudas,45)
  }
 }
})
