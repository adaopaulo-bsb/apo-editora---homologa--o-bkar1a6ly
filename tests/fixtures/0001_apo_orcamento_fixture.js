// Banco descartável de teste, nunca instalar no Skip.
migrate(app=>{
 const users=app.findCollectionByNameOrId('users')
 users.fields.add(new SelectField({name:'role',values:['autor','editor','admin'],maxSelect:1}))
 app.save(users)
 const rel=(name,col,required=false)=>({name,type:'relation',collectionId:col.id,maxSelect:1,required})
 const txt=name=>({name,type:'text'})
 const num=name=>({name,type:'number',onlyInt:true,min:0})
 const bool=name=>({name,type:'bool'})
 const date=name=>({name,type:'date'})
 const auto=[{name:'created',type:'autodate',onCreate:true},{name:'updated',type:'autodate',onCreate:true,onUpdate:true}]
 const criar=(name,fields,rules={})=>{const c=new Collection({name,type:'base',fields:[...fields,...auto],...rules});app.save(c);return c}
 const autores=criar('autores',[rel('usuario',users,true)])
 const obras=criar('obras',[txt('titulo'),rel('autor_id',users),rel('autor',autores),num('palavras'),bool('exclusao_logica')])
 const arquivos=criar('arquivos',[rel('obra',obras,true),txt('tipo'),{name:'arquivo',type:'file',maxSelect:1,maxSize:3000000,mimeTypes:['text/plain'],protected:true}])
 criar('raio_x',[rel('obra',obras,true),num('nota_prontidao'),txt('status'),txt('versao')])
 criar('jobs',[rel('obra',obras,true),rel('arquivo',arquivos),txt('tipo'),txt('estado'),num('tentativas'),num('etapa_indice')])
 criar('config',[txt('chave'),txt('valor')])
 criar('auditoria',[txt('acao'),txt('resultado'),txt('detalhe')])
 criar('metricas_obra',[rel('obra_id',obras,true),rel('arquivo_id',arquivos),num('laudas'),num('palavras'),num('caracteres_com_espacos'),num('paginas_estimadas')])
 const serv=criar('servicos',[txt('codigo'),txt('nome'),txt('unidade'),txt('descricao'),num('camada'),num('preco_centavos'),num('prazo_dias_uteis'),bool('ativo')])
 const prec=criar('tabela_precos',[txt('servico_codigo'),txt('unidade'),num('preco_min_centavos'),num('preco_max_centavos'),date('vigente_de'),date('vigente_ate'),bool('ativo')])
 const prazo=criar('tabela_prazos',[txt('servico_codigo'),num('prazo_min_dias_uteis'),num('prazo_max_dias_uteis'),date('vigente_de'),date('vigente_ate'),bool('ativo')])
 const pedidos=criar('pedidos',[rel('obra',obras,true),rel('servico',serv,true),txt('estado'),txt('status'),num('preco_centavos'),num('total_firme_centavos'),num('abatimento_parecer_centavos'),num('prazo_dias_uteis'),date('validade_ate')])
 criar('pedido_itens',[rel('pedido_id',pedidos,true),txt('servico_codigo'),num('quantidade'),num('preco_unitario_centavos'),num('subtotal_centavos'),num('prazo_min_dias_uteis'),num('prazo_max_dias_uteis')])
 criar('notificacoes',[rel('destinatario',users,true),txt('titulo'),txt('conteudo')],{listRule:"destinatario = @request.auth.id && @request.auth.id != ''",viewRule:"destinatario = @request.auth.id && @request.auth.id != ''"})
 const rows=[['parecer_ate_60k','fixo',35000,55000],['parecer_60k_120k','fixo',55000,80000],['parecer_acima_120k','fixo',80000,110000],['preparacao_nivel_1','lauda',900,1600],['preparacao_nivel_2','lauda',1200,2500],['preparacao_nivel_3','lauda',2500,4000],['diagramacao','pagina',600,1200],['capa','fixo',60000,180000],['isbn_ficha','fixo',6000,15000],['impressao','exemplar',0,0]]
 for(const [codigo,unidade,min,max] of rows){
  const sr=new Record(serv);sr.set('codigo',codigo);sr.set('nome',codigo);sr.set('unidade',unidade);sr.set('ativo',true);app.save(sr)
  const pr=new Record(prec);pr.set('servico_codigo',codigo);pr.set('unidade',unidade);pr.set('preco_min_centavos',min);pr.set('preco_max_centavos',max);pr.set('vigente_de','2020-01-01 00:00:00.000Z');pr.set('ativo',true);app.save(pr)
  const zr=new Record(prazo);zr.set('servico_codigo',codigo);zr.set('prazo_min_dias_uteis',3);zr.set('prazo_max_dias_uteis',5);zr.set('vigente_de','2020-01-01 00:00:00.000Z');zr.set('ativo',true);app.save(zr)
 }
})
