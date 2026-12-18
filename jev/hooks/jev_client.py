"""Cliente mínimo do TypeSafe Jev para os hooks do Claude Code.

Sem dependências externas. Nunca levanta exceção para o chamador: devolve None
quando a API falha, para o hook seguir em silêncio (a sessão nunca trava por causa do Jev).
"""
import json, os, re, time, urllib.request
from pathlib import Path

JEV_DIR = Path.home() / ".claude" / "jev"
LOG_DIR = JEV_DIR / "logs"
CONFIG = JEV_DIR / "config.json"
API = "https://api.typesafe.ai/v1/systemone"
# Versão fixa: "jev-latest" muda sozinho e mudaria o comportamento dos hooks sem aviso.
# Para trocar, use a chave "model" do config.json.
DEFAULT_MODEL = "jev-1.14.0"


def config():
    try:
        return json.loads(CONFIG.read_text())
    except Exception:
        return {"mode": "shadow"}


def api_key():
    key = os.environ.get("TYPESAFE_API_KEY")
    if key:
        return key
    # Hooks do app desktop não herdam o ambiente do shell: ler a chave direto de ~/.zshenv (fallback ~/.zshrc).
    for name in (".zshenv", ".zshrc"):
        try:
            m = re.search(r"^\s*export\s+TYPESAFE_API_KEY=['\"]?([^'\"\s]+)", (Path.home() / name).read_text(), re.M)
            if m:
                return m.group(1)
        except Exception:
            pass
    return None


def ask(state, questions, timeout=4.0):
    """Uma requisição com todas as perguntas em paralelo. Devolve (answers, usage, ms) ou None."""
    key = api_key()
    if not key:
        return None
    body = json.dumps({"state": state, "model": config().get("model", DEFAULT_MODEL), "questions": questions}).encode()
    req = urllib.request.Request(API, data=body, method="POST",
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            out = json.load(r)
    except Exception as e:
        log("errors", {"error": str(e)[:300]})
        return None
    return out["answers"], out.get("usage", {}), int((time.time() - t0) * 1000)


def log(name, record):
    try:
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        record = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), **record}
        with open(LOG_DIR / f"{name}.jsonl", "a") as f:
            f.write(json.dumps(record, ensure_ascii=False) + "\n")
    except Exception:
        pass
