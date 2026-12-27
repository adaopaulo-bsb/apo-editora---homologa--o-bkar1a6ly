"""Teste de integração isolado com PocketBase real; sem SMTP, IA ou serviços externos."""
import json, os, shutil, socket, sqlite3, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PB=Path(os.environ["APO_POCKETBASE_BIN"]).resolve()
ENV={"PATH":os.environ.get("PATH",""),"HOME":""}
PASSWORD="ApoFixtureOnly123!"
OPENER=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def run(tmp):
    tmp=Path(tmp); hooks=tmp/"hooks"; migrations=tmp/"migrations"; hooks.mkdir(); migrations.mkdir()
    shutil.copy(ROOT/"pocketbase/hooks/apo_orcamentos.js",hooks/"apo_orcamentos.pb.js")
    shutil.copy(ROOT/"pocketbase/hooks/arquivos_raio_x.js",hooks/"arquivos_raio_x.pb.js")
    shutil.copy(ROOT/"tests/fixtures/0001_apo_orcamento_fixture.js",migrations)
    shutil.copy(ROOT/"pocketbase/migrations/0037_apo_orcamento_comercial.js",migrations)
    shutil.copy(ROOT/"pocketbase/migrations/0038_apo_email_hml.js",migrations)
    shutil.copy(ROOT/"pocketbase/hooks/avisos_autor.js",hooks/"avisos_autor.pb.js")
    args=[str(PB),"--dir="+str(tmp/"data"),"--hooksDir="+str(hooks),"--migrationsDir="+str(migrations)]
    subprocess.run(args+["migrate","up"],env=ENV,check=True)
    subprocess.run(args+["superuser","upsert","fixture@example.invalid",PASSWORD],env=ENV,check=True)
    def snapshot():
        with sqlite3.connect((tmp/"data"/"data.db").as_uri()+"?mode=ro",uri=True) as db:
            return tuple(db.execute(q).fetchall() for q in (
                "SELECT file,applied FROM _migrations ORDER BY file",
                "SELECT id,name,fields,indexes,listRule,viewRule,createRule,updateRule,deleteRule FROM _collections ORDER BY name",
                "SELECT * FROM tabela_precos ORDER BY id",
                "SELECT * FROM servicos ORDER BY id",
            ))
    baseline=snapshot()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
    base=f"http://127.0.0.1:{port}"
    with (tmp/"server.log").open("w+") as log:
        server=subprocess.Popen(args+["serve",f"--http=127.0.0.1:{port}","--hooksWatch=false"],env=ENV,stdout=log,stderr=log)
        def req(path,method="GET",data=None,token=None,expected=(200,)):
            headers={"Content-Type":"application/json"}
            if token:headers["Authorization"]=token
            request=urllib.request.Request(base+path,None if data is None else json.dumps(data).encode(),headers,method=method)
            try:
                with OPENER.open(request,timeout=8) as r:status,raw=r.status,r.read()
            except urllib.error.HTTPError as e:status,raw=e.code,e.read()
            assert status in expected,(method,path,status,raw[:500])
            return json.loads(raw)
        def coll(name):return "/api/collections/"+name+"/records"
        def login(name,email):return req("/api/collections/"+name+"/auth-with-password","POST",{"identity":email,"password":PASSWORD})["token"]
        try:
            for _ in range(60):
                try:req("/api/health");break
                except (urllib.error.URLError,ConnectionError):
                    if server.poll() is not None:raise RuntimeError("PB encerrou")
                    time.sleep(.25)
            else:raise RuntimeError("PB não iniciou")
            admin=login("_superusers","fixture@example.invalid")
            def user(name,role,verified=True):
                email=name+"@example.invalid"
                u=req(coll("users"),"POST",{"email":email,"password":PASSWORD,"passwordConfirm":PASSWORD,"role":role,"verified":verified},admin)
                return u["id"],login("users",email)
            editor_id,editor=user("editor","editor")
            author_id,author=user("author","autor")
            _,other=user("other","autor")
            _,unverified=user("unverified","editor",False)
            obra=req(coll("obras"),"POST",{"titulo":"Fictícia","autor_id":author_id,"palavras":50000},admin)["id"]
            arquivo=req(coll("arquivos"),"POST",{"obra":obra,"tipo":"manuscrito"},admin)["id"]
            req(coll("raio_x"),"POST",{"obra":obra,"nota_prontidao":65,"status":"pronto","versao":"v1"},admin)
            req(coll("metricas_obra"),"POST",{"obra_id":obra,"arquivo_id":arquivo,"palavras":50000,"caracteres_com_espacos":306000,"paginas_estimadas":160},admin)
            endpoint="/backend/v1/orcamentos/"+obra+"/acao"
            def action(token,acao,expected=(200,),**kw):return req(endpoint,"POST",{"acao":acao,**kw},token,expected)
            initial=action(author,"contexto");ctx=initial["contexto"];assert ctx["caracteres"]==306000 and ctx["medicaoAutomatica"]
            n1=next(s for s in initial["catalogo"] if s["codigo"]=="preparacao_nivel_1");assert (n1["min"],n1["max"])==(1200,2200),n1
            action(other,"contexto",(404,));action(unverified,"contexto",(403,));action(None,"contexto",(403,))
            argsq={"palavras":50000,"caracteres":306000,"paginas":160,"exemplares":100,"servicos":["parecer","preparacao_nivel_2","diagramacao","capa","isbn_ficha","impressao"]}
            plano=action(author,"simular",**argsq)["plano"]
            assert (plano["minimo"],plano["maximo"],plano["pendentes"])==(477000,938000,1),plano
            assert req(coll("pedidos"),token=admin)["totalItems"]==0
            assert action(author,"simular",**{**argsq,"caracteres":0,"palavras":1})["plano"]==plano
            action(editor,"solicitar",(403,),**argsq)
            qid=action(author,"solicitar",**argsq)["id"]
            action(author,"solicitar",(409,),**argsq)
            entry=coll("apo_orcamentos")+"/"+qid
            q=req(entry,token=author);assert q["estado"]=="solicitado"
            req(entry,token=other,expected=(403,404))
            req(entry,"PATCH",{"estado":"aceito"},author,expected=(400,403,404))
            req(entry,"PATCH",{"estado":"aceito"},editor,expected=(400,403,404))
            action(author,"aceitar",(409,),orcamento=qid,revisao=1,confirmado=True)
            itens=[{"codigo":i["codigo"],"valor":i["subtotalMin"] or 50000,"prazo":5,"quantidade":i["quantidade"]} for i in plano["itens"]]
            valid={"orcamento":qid,"revisao":1,"itens":itens,"confirmado":True}
            action(author,"validar",(403,),**valid)
            action(editor,"validar",(400,),**{**valid,"confirmado":False})
            action(editor,"validar",**valid)
            q=req(entry,token=author);assert q["estado"]=="validado" and q["editor"]==editor_id
            assert req(coll("pedidos"),token=admin)["totalItems"]==0
            action(other,"aceitar",(404,),orcamento=qid,revisao=2,confirmado=True)
            action(author,"aceitar",(409,),orcamento=qid,revisao=1,confirmado=True)
            action(author,"ajustes",orcamento=qid,revisao=2,comentario="Conferir prazo")
            action(editor,"validar",**{**valid,"revisao":3})
            action(author,"aceitar",orcamento=qid,revisao=4,confirmado=True)
            action(author,"aceitar",(409,),orcamento=qid,revisao=4,confirmado=True)
            q=req(entry,token=author);assert q["estado"]=="aceito"
            pedidos=req(coll("pedidos"),token=admin)["items"]
            assert len(pedidos)==len(itens)
            assert all(p["estado"]=="aprovado" and p["status"]=="aceito" for p in pedidos)
            assert sum(p["preco_centavos"] for p in pedidos)==527000
            assert req(coll("pedido_itens"),token=admin)["totalItems"]==len(itens)
            assert req(coll("notificacoes"),token=author)["totalItems"]==3
            mails=req(coll("apo_emails_hml"),token=editor)["items"]
            assert len(mails)==3 and all(m["destinatario"]==author_id and m["caminho"]=="/minha-area/obra/"+obra+"#orcamento-comercial" for m in mails),mails
            assert {m["evento"] for m in mails}=={"raio_x_pronto","orcamento_validado"}
            assert req(coll("apo_emails_hml"),token=author)["totalItems"]==0
            req(coll("apo_emails_hml"),"POST",{},editor,expected=(400,403,404))
            new_file=req(coll("arquivos"),"POST",{"obra":obra,"tipo":"manuscrito"},admin)["id"]
            new_ctx=action(author,"contexto")["contexto"]
            assert not new_ctx["medicaoAutomatica"] and new_ctx["caracteres"]==0 and new_ctx["arquivo"]==new_file,new_ctx
            assert req(coll("notificacoes"),token=other)["totalItems"]==0
            # Um upload real, não métricas pré-preenchidas; acima do limite do Raio-X.
            texto=("Maré calma e céu azul.\n"*4000)+"Fim do manuscrito."
            boundary="APO-fixture-boundary"
            parts=[]
            for key,value in {"obra":obra,"tipo":"manuscrito"}.items():
                parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode())
            parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="arquivo"; filename="integral.txt"\r\nContent-Type: text/plain\r\n\r\n'.encode()+texto.encode()+b"\r\n")
            parts.append(f'--{boundary}--\r\n'.encode())
            upload=urllib.request.Request(base+coll("arquivos"),b"".join(parts),{"Authorization":admin,"Content-Type":"multipart/form-data; boundary="+boundary},method="POST")
            with OPENER.open(upload,timeout=8) as response: uploaded=json.loads(response.read())
            ctx=action(author,"contexto")["contexto"]
            assert ctx["arquivo"]==uploaded["id"] and ctx["medicaoAutomatica"],ctx
            assert ctx["caracteres"]==len(texto) and ctx["palavras"]==len(texto.split()),ctx
            assert req(coll("metricas_obra"),token=admin)["totalItems"]==2
            quota_id,quota_token=user("quota","autor")
            other_id,other_token=user("outraquota","autor")
            legacy=req(coll("autores"),"POST",{"usuario":quota_id},admin)["id"]
            path="/backend/v1/raio-x/cota"
            def cota(token,obra=None,expected=(200,)):
                return req(path+("?obra="+obra if obra else ""),token=token,expected=expected)
            def upload_nova(dono,legacy_id=None):
                dados={"titulo":"Quota fictícia","autor_id":dono} if legacy_id is None else {"titulo":"Quota legada","autor":legacy_id}
                work=req(coll("obras"),"POST",dados,admin)["id"]
                f=req(coll("arquivos"),"POST",{"obra":work,"tipo":"manuscrito"},admin)["id"]
                return work,f
            assert cota(quota_token)=={"limite":2,"usadas":0}
            cota(None,expected=(401,403))
            w1,f1=upload_nova(quota_id)
            assert cota(quota_token,w1)=={"limite":2,"usadas":1,"situacao":"em_analise"}
            jobs1=req(coll("jobs"),token=admin)["items"]
            assert any(j["obra"]==w1 and j["arquivo"]==f1 for j in jobs1)
            req(coll("arquivos"),"POST",{"obra":w1,"tipo":"manuscrito"},admin)
            assert cota(quota_token)["usadas"]==1
            req(coll("raio_x"),"POST",{"obra":w1,"nota_prontidao":70,"status":"pronto","versao":"v1"},admin)
            assert cota(quota_token,w1)=={"limite":2,"usadas":1,"situacao":"pronto"}
            w2,f2=upload_nova(quota_id,legacy)
            assert cota(quota_token,w2)=={"limite":2,"usadas":2,"situacao":"em_analise"}
            w3,f3=upload_nova(quota_id)
            assert cota(quota_token,w3)=={"limite":2,"usadas":2,"situacao":"limite"}
            assert all(j["obra"]!=w3 for j in req(coll("jobs"),token=admin)["items"])
            cota(other_token,w1,expected=(404,))
            assert cota(other_token)=={"limite":2,"usadas":0}
            w4,f4=upload_nova(other_id)
            assert cota(other_token,w4)=={"limite":2,"usadas":1,"situacao":"em_analise"}
            print("PASS: cota por titular, reserva pendente, deduplicação após resultado e autor legado; vínculo com arquivo e isolamento.")
            assert snapshot()==baseline,"Histórico, schema, preços ou catálogo alterados"
            print("PASS: histórico, schema, catálogo e preços da fixture HML permanecem idênticos após os testes.")
            print("PASS: cálculo, cotação, validação, isolamento, revisão, aceite transacional, pedidos, notificações e leitura integral de TXT.")
        except Exception:
            log.flush(); log.seek(0); print(log.read()[-10000:]); raise
        finally:
            server.terminate()
            try:server.wait(timeout=5)
            except subprocess.TimeoutExpired:server.kill();server.wait()
if __name__=="__main__":
    with tempfile.TemporaryDirectory(prefix="apo-orcamento-fixture-") as tmp:run(tmp)
