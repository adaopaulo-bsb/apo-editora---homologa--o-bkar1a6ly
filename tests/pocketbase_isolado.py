"""Teste de integração em PocketBase real. Tudo temporário, nenhuma conta externa."""
import base64
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]
PB = Path(os.environ["APO_POCKETBASE_BIN"]).resolve()
PASSWORD = "ApoFixtureOnly123!"
# Nunca herda variáveis de segredo, SMTP ou endereços do portal.
ENV = {"PATH": os.environ.get("PATH", ""), "HOME": "", "APO_AUDIO_EMAIL_ENABLED": "false"}
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

def main(tmp):
    tmp = Path(tmp)
    hooks, migrations = tmp / "hooks", tmp / "migrations"
    hooks.mkdir()
    migrations.mkdir()
    shutil.copy(ROOT / "pocketbase/hooks/apo_audiolivros.js", hooks / "apo_audiolivros.pb.js")
    shutil.copy(ROOT / "tests/fixtures/0001_apo_audio_fixture.js", migrations)
    for name in ("0034a_0035_apo_audiolivros.js", "0035_apo_audiolivros.js"):
        shutil.copy(ROOT / "pocketbase/migrations" / name, migrations)
    args = [str(PB), "--dir=" + str(tmp/"data"), "--hooksDir=" + str(hooks), "--migrationsDir=" + str(migrations)]
    # Primeiro instala exatamente o schema legado do Skip, sem os índices.
    subprocess.run(args + ["migrate","up"], env=ENV, check=True)
    # Em seguida, migração aditiva sobre a instalação anterior.
    shutil.copy(ROOT / "pocketbase/migrations/0036_apo_audio_seguranca.js", migrations)
    subprocess.run(args + ["migrate","up"], env=ENV, check=True)
    subprocess.run(args + ["superuser","upsert","fixture@example.invalid",PASSWORD], env=ENV, check=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base = "http://127.0.0.1:" + str(port)
    log = (tmp/"server.log").open("w+")
    server = subprocess.Popen(args + ["serve","--http=127.0.0.1:"+str(port),"--hooksWatch=false"], env=ENV, stdout=log, stderr=log)
    def req(path, method="GET", data=None, token=None, expected=(200,), multipart=None):
        headers = {}
        if token: headers["Authorization"] = token
        if multipart:
            boundary = "apo-fixture-" + uuid.uuid4().hex
            chunks = []
            for k, v in data.items():
                chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
            chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="arquivo"; filename="teste.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n'.encode() + multipart + b"\r\n")
            chunks.append(f'--{boundary}--\r\n'.encode())
            body = b"".join(chunks)
            headers["Content-Type"] = "multipart/form-data; boundary=" + boundary
        elif data is not None:
            body = json.dumps(data).encode()
            headers["Content-Type"] = "application/json"
        else:
            body = None
        request = urllib.request.Request(base + path, body, headers, method=method)
        try:
            with OPENER.open(request, timeout=8) as r:
                status, raw = r.status, r.read()
        except urllib.error.HTTPError as e:
            status, raw = e.code, e.read()
        assert status in expected, (method, path.split("?")[0], status, raw[:400])
        try: return json.loads(raw)
        except (UnicodeError,ValueError): return raw
    def coll(name): return "/api/collections/" + name + "/records"
    def login(name,email): return req("/api/collections/"+name+"/auth-with-password","POST",{"identity":email,"password":PASSWORD})["token"]
    try:
        for _ in range(60):
            try:
                req("/api/health")
                break
            except (urllib.error.URLError, ConnectionError):
                if server.poll() is not None: raise RuntimeError("PocketBase encerrou")
                time.sleep(.25)
        else: raise RuntimeError("PocketBase não iniciou")
        admin = login("_superusers","fixture@example.invalid")
        def user(name,role,verified=True):
            email = name + "@example.invalid"
            r = req(coll("users"),"POST",{"email":email,"password":PASSWORD,"passwordConfirm":PASSWORD,"role":role,"verified":verified},admin)
            return r["id"], login("users",email)
        editor_id, editor = user("editor","editor")
        _, unverified = user("unverified","editor",False)
        author_id, author = user("author","autor")
        other_id, other = user("other","autor")
        profile = req(coll("autores"),"POST",{"usuario":author_id},admin)["id"]
        obra = req(coll("obras"),"POST",{"titulo":"Fictícia","autor_id":author_id},admin)["id"]
        fallback = req(coll("obras"),"POST",{"titulo":"Fictícia 2","autor":profile},admin)["id"]
        plan_data = {"obra":obra,"titulo":"Exemplo","texto_original":"Primeiro bloco.\n\nSegundo bloco.\n\nTerceiro bloco.","tags":"[softly]\n\n[hopeful]","direitos_confirmados":True,"reserva":1,"editor":other_id}
        plans, edits = coll("apo_audio_roteiros"), coll("apo_audio_entregas")
        for t in (unverified,author,other,None):
            req(plans,"POST",plan_data,t,expected=(400,401,403,404))
        plan = req(plans,"POST",plan_data,editor)
        assert plan["editor"] == editor_id and plan["reserva"] > 1
        saved = json.loads(plan["roteiro_json"])
        assert saved["simulation"] is True
        assert len(saved["items"]) == 3
        assert "".join(saved["pieces"]) == plan_data["texto_original"]
        assert saved["items"][0]["next_text"] == "Segundo bloco."
        assert saved["items"][2]["previous_text"] == "Segundo bloco."
        assert plan["reserva"] == saved["reserve"]
        req(plans,"POST",plan_data,editor,expected=(400,409))
        for t in (author,other,None):
            req(plans+"/"+plan["id"],token=t,expected=(401,403,404))
        req(plans+"/"+plan["id"],"PATCH",{"reserva":1},editor,expected=(400,403,404))
        # Arquivo de silêncio, apenas para validar MIME/ACL, sem síntese de voz.
        mp3 = base64.b64decode("SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/8yDEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV//MixCcAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/8yDETwAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//MgxHYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zIMSdAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/8yLExAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zIMTYAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/8yDE2AAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV")
        payload = {"obra":obra,"roteiro":plan["id"],"titulo":"Versão fictícia","direitos_confirmados":"true","revisao_confirmada":"true","status":"aprovada","comentario_autor":"forjado","chave_envio":str(uuid.uuid4())}
        for t in (author,unverified):
            req(edits,"POST",payload,t,expected=(400,401,403,404),multipart=mp3)
        req(edits,"POST",{**payload,"obra":fallback},editor,expected=(400,404),multipart=mp3)
        edition = req(edits,"POST",payload,editor,multipart=mp3)
        assert edition["status"] == "aguardando_autor" and not edition["comentario_autor"]
        req(edits,"POST",payload,editor,expected=(400,409),multipart=mp3)
        entry = edits+"/"+edition["id"]
        req(entry,token=author)
        req(entry,token=other,expected=(403,404))
        req(entry,"PATCH",{"status":"aprovada"},author,expected=(400,403,404))
        files="/api/files/"+edition["collectionId"]+"/"+edition["id"]+"/"+edition["arquivo"]
        req(files,expected=(401,403,404))
        for t, ok in [(author,True),(other,False)]:
            ft=req("/api/files/token","POST",{},t)["token"]
            req(files+"?token="+urllib.parse.quote(ft),expected=(200,) if ok else (401,403,404))
        answer="/backend/v1/audiolivros/"+edition["id"]+"/responder"
        req(answer,"POST",{"decisao":"aprovar"},other,expected=(404,))
        req(answer,"POST",{"decisao":"ajustes"},author,expected=(400,))
        req(answer,"POST",{"decisao":"ajustes","comentario":"Rever pausa."},author)
        req(answer,"POST",{"decisao":"aprovar"},author,expected=(409,))
        assert req(entry,token=author)["status"] == "ajustes_pedidos"
        assert req(coll("notificacoes"),token=author)["totalItems"] == 1
        assert req(coll("notificacoes"),token=other)["totalItems"] == 0
        e2 = req(edits,"POST",{**payload,"obra":fallback,"roteiro":"","chave_envio":str(uuid.uuid4())},editor,multipart=mp3)
        req(edits+"/"+e2["id"],token=author)
        req("/backend/v1/audiolivros/"+e2["id"]+"/responder","POST",{"decisao":"aprovar"},author)
        assert req(edits+"/"+e2["id"],token=author)["status"] == "aprovada"
        print("PASS: migrações, hooks, permissões, deduplicação, avisos, arquivo protegido e resposta do autor.")
    except Exception:
        log.flush(); log.seek(0); print(log.read()[-8000:]); raise
    finally:
        server.terminate()
        try: server.wait(timeout=5)
        except subprocess.TimeoutExpired: server.kill(); server.wait()
        log.close()

if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="apo-pb-fixture-") as tmp:
        main(tmp)
