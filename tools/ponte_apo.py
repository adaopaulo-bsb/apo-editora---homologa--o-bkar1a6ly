"""Ponte local APO: JSON exportado -> Laboratório 1.2.1, sem acesso ao .env.
Simulação padrão; geração real requer --real + confirmação explícita.
Não envia ao portal, não faz montagem e não repete requisições incertas.
"""
import argparse
import hashlib
import json
import math
import re
import time
import urllib.request
from pathlib import Path

URL = "http://127.0.0.1:8765"
LIMIT = 7000
PARAMS = {"stability": .5, "similarity": .75, "seed": 20261209, "batch": "single"}
MODEL = "eleven_v4"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

def check(condition, message):
    if not condition:
        raise RuntimeError(message)

def read_plan(path):
    p = json.loads(path.read_text(encoding="utf-8-sig"))
    check(p.get("version") == "apo-audiolivros-1" and p.get("simulation") is True, "Formato inesperado.")
    check(re.fullmatch(r"[a-z0-9]{15}", p.get("plan_id", "")), "ID de roteiro inválido.")
    check(p.get("model") == MODEL and p.get("language") == "pt" and
          all(p.get(k) == PARAMS[k] for k in ("stability", "similarity", "seed")), "Perfil divergente.")
    check(isinstance(p.get("source"), str) and 0 < len(p["source"]) <= LIMIT, "Original inválido.")
    pieces = re.split(r"((?:\r?\n)[ \t]*(?:\r?\n)(?:[ \t]*\r?\n)*)", p["source"])
    check(pieces == p.get("pieces"), "O original não confere.")
    blocks = [s.strip() for s in pieces[::2] if s.strip()]
    items = p.get("items", [])
    check(isinstance(items, list) and len(items) == len(blocks) and len(blocks) > 0, "Blocos inválidos.")
    total = 0
    for i, item in enumerate(items):
        tag = item.get("tags", "")
        check(isinstance(tag, str) and (not tag or re.fullmatch(r"(?:\[[^\[\]\r\n]{1,200}\][ \t]*)+", tag)), "Tags inválidas.")
        text = (tag + "\n" if tag else "") + blocks[i]
        prev = blocks[i-1] if i else ""
        nxt = blocks[i+1] if i+1 < len(blocks) else ""
        reserve = len(text)+len(prev)+len(nxt)
        check(item == {"id": str(i+1), "text": text, "previous_text": prev, "next_text": nxt,
                       "original": blocks[i], "tags": tag, "reserve": reserve}, "Conteúdo alterado.")
        check(not re.search(r"\[[^\]]*\]", blocks[i]) and max(map(len, (text, prev, nxt))) <= 3000, "Bloco inválido.")
        total += reserve
    check(p.get("reserve") == total and 0 < total <= LIMIT, "Reserva não confere.")
    return p

class Local:
    def __init__(self):
        self.token = ""
    def req(self, path, payload=None, raw=False):
        req = urllib.request.Request(URL + path,
            data=None if payload is None else json.dumps(payload, ensure_ascii=False).encode(),
            headers={"Content-Type": "application/json", "X-APO-Token": self.token})
        with OPENER.open(req, timeout=30) as response:
            result = response.read()
        return result if raw else json.loads(result)
    def connect(self):
        check(self.req("/health").get("version") == "1.2.1", "Abra o laboratório v1.2.1.")
        defaults = self.req("/defaults")
        check(defaults.get("model") == MODEL and re.fullmatch(r"[A-Za-z0-9]{20}", defaults.get("voice", "")), "Perfil local inválido.")
        self.voice = defaults["voice"]
        m = re.search(r'const token="([^"]+)"', self.req("/", raw=True).decode())
        check(m is not None, "Token local indisponível.")
        self.token = m.group(1)

def ensure_idle(history):
    check(history.get("limit") == LIMIT and isinstance(history.get("reserved"), int), "Orçamento local divergente.")
    check(not any(j["status"] in ("fila", "executando", "incerto") for j in history["jobs"]), "Lote ativo ou incerto; não reenvie.")
    check(not any(r["mode"] == "real" and (r["status"] in ("pendente", "enviando", "incerto") or
          r["status"].startswith("falha") or (r["status"] == "gerado" and r["actual"] is None))
          for r in history["runs"]), "Há tentativas com custo incerto; confira o histórico.")

def authorize(local, reserve, confirm):
    h = local.req("/history")
    ensure_idle(h)
    v = local.req("/validate", {})
    check(isinstance(v.get("voice"), str) and v["voice"].strip(), "Voz configurada no laboratório não confirmada.")
    print("Voz confirmada pelo laboratório:", v["voice"])
    factor = v.get("factor")
    check(type(factor) in (int, float) and 0 < factor <= 10 and math.isfinite(factor), "Fator desconhecido.")
    check(type(v.get("used")) is int and type(v.get("limit")) is int, "Saldo desconhecido.")
    check(reserve <= LIMIT - h["reserved"] and reserve <= v["limit"] - v["used"], "Saldo insuficiente.")
    print(f"Reserva máxima do lote: {reserve} créditos. Limite local restante: {LIMIT-h['reserved']}.")
    check(confirm("Após conferir histórico e saldo na ElevenLabs, digite AUTORIZO: ") == "AUTORIZO", "Cancelado.")
    return factor

def run(plan, local, output, real=False, confirm=input, pause=time.sleep):
    local.connect()
    # Estimar cada bloco comparando exatamente o payload que o laboratório enviaria.
    expected = []
    for item in plan["items"]:
        payload = {k: item[k] for k in ("text", "previous_text", "next_text")}
        payload.update(PARAMS)
        estimate = local.req("/estimate", payload)["items"]
        wire = {"text": item["text"], "model_id": MODEL, "language_code": "pt",
                "voice_settings": {"stability": .5, "similarity_boost": .75}, "seed": PARAMS["seed"]}
        wire.update({k: item[k] for k in ("previous_text", "next_text") if item[k]})
        check(len(estimate) == 1 and estimate[0]["payload"] == wire and estimate[0]["reserve_characters"] == item["reserve"],
              "Estimativa ou payload local divergente.")
        expected.append((item, payload))
    factor = 1
    mode = "real" if real else "simulado"
    h = local.req("/history")
    ensure_idle(h)
    fingerprint = hashlib.sha256(json.dumps(plan, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    ids = [hashlib.sha256(f"APO-v1:{plan['plan_id']}:{mode}:{i['id']}".encode()).hexdigest()[:32] for i, _ in expected]
    check(not any(j["id"] in ids for j in h["jobs"]) and
          not any(r.get("job_id") in ids for r in h["runs"]), "Lote já registrado; não será repetido.")
    if real:
        check(not output.exists(), "A pasta de destino já existe; não sobrescrever.")
        # Leitura para calcular fator e saldo; worker também valida novamente.
        v = local.req("/validate", {})
        factor = v.get("factor")
        check(type(factor) in (int,float) and 0 < factor <= 10 and math.isfinite(factor), "Fator desconhecido.")
        reserve = sum(math.ceil(i["reserve"] * max(1, factor)) for i, _ in expected)
        check(reserve <= LIMIT, "Lote excede orçamento.")
        check(authorize(local, reserve, confirm) == factor, "Fator mudou; interrompido.")
        output.mkdir(exist_ok=False)
    else:
        reserve = plan["reserve"]
        print(f"Simulação: {len(expected)} bloco(s), reserva teórica {reserve}, custo real 0.")
    total = 0
    initial_reserved = h["reserved"]
    audit = []
    for (item, payload), job_id in zip(expected, ids):
        h = local.req("/history")
        ensure_idle(h)
        check(h["reserved"] == initial_reserved + total, "Orçamento local mudou; interrompido.")
        max_cost = math.ceil(item["reserve"] * max(1, factor))
        args = dict(payload, mode=mode, job_id=job_id)
        if real:
            args.update(confirm="AUTORIZO", reconciled=True, max_authorized=max_cost)
        print(f"Bloco {item['id']}/{len(expected)}: {mode}.", flush=True)
        accepted = local.req("/run", args)  # sem retry
        check(accepted.get("job_id") == job_id, "Identificador divergente. Não reenvie.")
        job = None
        for _ in range(300):
            h = local.req("/history")
            job = next((j for j in h["jobs"] if j["id"] == job_id), None)
            if job and job["status"] not in ("fila", "executando"):
                break
            pause(2)
        check(job and job["status"] == "concluido", "Lote não concluído. Não reenvie.")
        # history() do lab 1.2.1 faz SELECT de runs antes de jobs. Se o
        # worker concluir entre esses SELECTs, o estado pode ser inconsistente.
        # Após observar concluído, releia SOMENTE o histórico; nunca repita POST.
        h = local.req("/history")
        job = next((j for j in h["jobs"] if j["id"] == job_id), None)
        check(job and job["status"] == "concluido", "Histórico mudou. Não reenvie.")
        rows = [r for r in h["runs"] if r.get("job_id") == job_id]
        check(len(rows) == 1, "Histórico divergente. Não reenvie.")
        row = rows[0]
        if real:
            check(row["status"] == "gerado" and type(row["actual"]) is int and 0 <= row["actual"] <= max_cost,
                  "Custo incerto. Não reenvie.")
            total += row["actual"]
            audio = local.req("/audio/" + str(row["id"]), raw=True)
            check(hashlib.sha256(audio).hexdigest() == row.get("sha"), "Integridade do áudio divergente.")
            name = f"bloco_{int(item['id']):03}.mp3"
            (output / name).write_bytes(audio)
            audit.append({"bloco": item["id"], "lab_id": row["id"], "arquivo": name,
                          "sha256": row["sha"], "request_id": row.get("request_id"), "creditos": row["actual"]})
            (output / "rastreabilidade.json").write_text(json.dumps({"roteiro": plan["plan_id"],
                "hash_roteiro": fingerprint, "creditos": total, "blocos": audit}, indent=2), encoding="utf-8")
        else:
            check(row["status"] == "simulado" and row["reserved"] == 0, "Simulação divergente.")
        check(h["reserved"] == initial_reserved + total, "Consumo local mudou. Não reenvie.")
    print(f"Concluído. Custo informado: {total} créditos.")
    return total

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("roteiro", nargs="?", type=Path)
    parser.add_argument("--real", action="store_true", help="Habilita modo real após confirmação de gasto.")
    args = parser.parse_args()
    path = args.roteiro
    if path is None:
        from tkinter import Tk, filedialog
        root = Tk()
        root.withdraw()
        selected = filedialog.askopenfilename(title="Selecione o roteiro APO exportado", filetypes=[("Roteiro JSON", "*.json")])
        root.destroy()
        if not selected:
            return
        path = Path(selected)
    p = read_plan(path)
    run(p, Local(), path.parent / ("APO-Audio-" + p["plan_id"]), args.real)

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Nunca registrar o corpo da requisição, credenciais ou texto.
        if isinstance(exc, RuntimeError):
            print("INTERROMPIDO:", exc)
        else:
            print("INTERROMPIDO:", type(exc).__name__ + ". Verifique o laboratório e o histórico.")
        print("Não repita gerações sem conferir o histórico e o saldo.")
        raise SystemExit(1)
