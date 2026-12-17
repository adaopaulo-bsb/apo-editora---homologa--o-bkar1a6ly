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
  linha('impressao','exemplar',null,null),linha('ilustracao','fixo',null,null)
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
 const arq={id:'manuscrito',getString:k=>k==='obra'?'obra':'manuscrito'}
 const fn=vm.runInNewContext(`const LIMITE_CARACTERES_PADRAO=60000;const configValor=()=>'';const cortarPorCapitulo=(s,n)=>s.slice(0,n);const resumoErro=String;${src.slice(a,b)};carregarTexto`,{$documents:{toMarkdown:()=>({markdown:inteiro})}})
 const out=fn({findRecordById:()=>arq},{getString:()=>arq.id},'obra')
 assert.equal(out.textoCompleto.length,400000);assert.equal(out.texto.length,60000);assert.equal(out.arquivoId,arq.id)
 const etapa=src.slice(src.indexOf("if (etapa === 'analisar')"))
 assert.ok(etapa.indexOf('metrica.set(')<etapa.indexOf('if (modoSimulado(app))'))
})
