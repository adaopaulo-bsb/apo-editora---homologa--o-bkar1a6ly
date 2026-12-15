// Fixture exclusivamente fictícia: não importar para o Skip.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  users.fields.add(new SelectField({name:'role', values:['autor','editor','admin'], maxSelect:1}))
  app.save(users)
  const rel = (name, col, required=false) => ({name, type:'relation', collectionId:col.id, maxSelect:1, required})
  const autores = new Collection({name:'autores', type:'base', fields:[rel('usuario',users,true)]})
  app.save(autores)
  app.save(new Collection({name:'obras',type:'base',fields:[
    {name:'titulo',type:'text',required:true},rel('autor_id',users),rel('autor',autores)]}))
  app.save(new Collection({name:'notificacoes',type:'base',
    listRule:"destinatario = @request.auth.id && @request.auth.id != ''",
    viewRule:"destinatario = @request.auth.id && @request.auth.id != ''",
    fields:[rel('destinatario',users,true),{name:'titulo',type:'text',required:true},{name:'conteudo',type:'text'}]}))
})
