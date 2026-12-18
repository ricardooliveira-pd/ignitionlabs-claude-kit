#!/usr/bin/env python3
"""Apoio ao /compact. O Jev não resume nada: escolhe trechos literais que precisam sobreviver.

  compact_hook.py pre   (PreCompact)   : avalia mensagens desde a última compactação e salva
                                          os trechos essenciais em compact/<session>.md
  compact_hook.py post  (SessionStart, matcher "compact"): compara a lista com o resumo nativo recém-escrito
                                          e reinjeta só o que o resumo não cobre (compact/<session>.delta.md).

O SessionStart roda antes de o resumo novo estar gravado no transcript (visto nos logs de 10–18/10: na 1ª
compactação não havia resumo e voltava a lista inteira, 19–37k caracteres; nas seguintes o delta era contra o
resumo ANTERIOR). Por isso o "post" espera o resumo desta compactação (mais novo que o "pre") por até POST_WAIT s;
se não aparecer, deixa compact/<session>.pending e o pending_hook resolve na 1ª mensagem depois da compactação.
O complemento é limitado a MAX_CHARS, priorizando os trechos com maior nota de "keep".

mode=shadow: "pre" e "post" rodam e gravam normalmente; o "post" só não injeta nada.
O modo do compact vem de config.json["compact"]; sem essa chave vale o "mode" global, e sem config.json vale shadow.
"""
import json, re, sys, time
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import jev_client as jev

OUT_DIR = jev.JEV_DIR / "compact"


def hook_mode():
    """shadow | live só para o compact: config.json["compact"], senão o "mode" global, senão shadow."""
    cfg = jev.config()
    m = cfg.get("compact") or cfg.get("mode") or "shadow"
    return m if m in ("shadow", "live") else "shadow"


KEEP_THRESHOLD = 0.60
MAX_ITEMS = 300
ITEM_CHARS = 500
TABLE_CHARS = 1500  # tabela não é quebrada abaixo disso
BATCH = 60  # trechos por requisição (2 Nouls cada); lotes vão em paralelo
DELTA_THRESHOLD = 0.60
MAX_CHARS = 4000   # teto do complemento reinjetado (antes: sem teto, 8–37k caracteres)
POST_WAIT = 4.0    # segundos esperando o resumo desta compactação aparecer no transcript
# Teste BlackFriday (2026-10-10): lista inteira 25k caracteres; só o que falta no resumo, 7k,
# e resumo + complemento ficou com 20/27 fatos completos (resumo sozinho: 15/27).
DELTA_Q = ("O `trecho` traz alguma informação que NÃO está em `resumo` e que o assistente precisaria para continuar o trabalho: "
           "um número, ID, caminho, URL, decisão, condição, ressalva ou pendência ausente ou incompleta no resumo? "
           "Se o resumo já cobre o trecho, mesmo com outras palavras, a resposta é não.")

# O trecho vai embutido em cada pergunta: referenciar `items[i]` no state degrada com muitos itens
# (piloto de busca no vault, 2026-09-30: top 3 em 2/10 por índice × 10/10 embutido).
KEEP_Q = ("O `trecho` registra algo que o assistente precisa lembrar para continuar o trabalho corretamente: "
          "uma decisão ou aprovação do usuário, uma restrição ou correção de rumo, um identificador concreto "
          "(caminho de arquivo, ID de página/widget, URL, nome de variável), um valor de referência (preço, percentual, data, "
          "medida, tabela de dados) ou uma pendência ainda não concluída? "
          "Conversa social e confirmações genéricas contam como não.")
NARRATION_Q = ("O `trecho` é só narração operacional passageira do assistente, sem fato ou decisão que importe depois? "
               "Avalie o conteúdo, não o idioma: português e inglês contam igual.")
# Exemplos nos dois idiomas: só com exemplos em português, narração em inglês escapava.
NARRATION_CRITERIA = {
    "true": ["Anuncia o próximo passo ou o status imediato de uma ação, sem resultado que importe depois.",
             "Exemplos: 'Vou tirar um screenshot.', 'Slides 3 e 4 ok. Validando e entregando.', "
             "\"Fixed — no more overlap. Let's run validation before delivering.\", "
             "\"Logo regenerated identically. Now let's install pptxgenjs.\", \"Good. Let's check slide 7.\""],
    "false": ["Registra um fato, número, decisão, problema encontrado, entrega com caminho de arquivo ou pendência.",
              "Exemplos: 'Encontrei um problema sério nos dois arquivos', 'Total a pagar: R$ 12.345,67', "
              "\"The deck is saved at RELATORIOS/v2.pptx\""],
}


def chunks(text):
    """Quebra a mensagem em blocos (parágrafo, item de lista, tabela) de até ITEM_CHARS.
    Cortar a mensagem inteira em 500 caracteres perdia os números e caminhos do fim (teste de 2026-10-10)."""
    blocks, heading = [], ""
    for para in re.split(r"\n\s*\n", text):
        para = para.strip()
        if not para:
            continue
        if re.fullmatch(r"#+ .*", para):
            heading = para.lstrip("# ").strip()
            continue
        if para.startswith("|"):
            # Tabela sozinha perde o sentido (teste de 2026-10-10: tabela de descontos com keep 0,07).
            # Vai junto com o parágrafo que a apresenta.
            if blocks and len(blocks[-1]) + len(para) <= TABLE_CHARS:
                para = blocks.pop() + "\n" + para
            elif heading:
                para = f"[{heading}] {para}"
            blocks.append(para[:TABLE_CHARS])
            continue
        else:
            parts = [p.strip() for p in re.split(r"\n(?=\s*(?:[-*]|\d+\.) )", para) if p.strip()]
        for part in parts:
            part = f"[{heading}] {part}" if heading else part
            while len(part) > ITEM_CHARS:
                cut = max(part.rfind(". ", 0, ITEM_CHARS), part.rfind("\n", 0, ITEM_CHARS))
                cut = cut + 1 if cut > ITEM_CHARS // 2 else ITEM_CHARS
                blocks.append(part[:cut].strip())
                part = part[cut:].strip()
            if part:
                blocks.append(part)
    return blocks


def candidates(transcript):
    entries = [json.loads(l) for l in open(transcript) if l.strip()]
    last = max((i for i, e in enumerate(entries) if e.get("isCompactSummary")), default=-1)
    items = []
    for e in entries[last + 1:]:
        msg = e.get("message") or {}
        if e.get("isMeta"):
            continue
        if e.get("type") == "user":
            content = msg.get("content")
            # Pedido com imagem/anexo chega como lista de blocos; tool_result fica de fora.
            if isinstance(content, list):
                content = "\n\n".join(b.get("text", "") for b in content if isinstance(b, dict) and b.get("type") == "text")
            if not isinstance(content, str):
                continue
            text = re.sub(r"<(system-reminder|local-command-stdout|command-name|command-message|command-args)>.*?</\1>", "", content, flags=re.S).strip()
            items += [{"role": "usuario", "text": c} for c in chunks(text)]
        elif e.get("type") == "assistant" and isinstance(msg.get("content"), list):
            for b in msg["content"]:
                if b.get("type") == "text" and b.get("text", "").strip():
                    items += [{"role": "assistente", "text": c} for c in chunks(b["text"])]
    return items[-MAX_ITEMS:]


def pre(event):
    items = candidates(event["transcript_path"])
    if not items:
        return
    goal = next((it["text"] for it in items if it["role"] == "usuario"), "")
    state = {"contexto": "Trechos de uma sessão de trabalho entre o usuário e um assistente de código, prestes a ser compactada.",
             "primeiro_pedido_da_sessao": goal}

    def ask_batch(start):
        q = {}
        for i in range(start, min(start + BATCH, len(items))):
            trecho = f"[{items[i]['role']}] {items[i]['text']}"
            q[f"keep::{i}"] = {"type": "noul", "instructions": {"trecho": trecho, "question": KEEP_Q}}
            q[f"narr::{i}"] = {"type": "noul", "instructions": {"trecho": trecho, "question": NARRATION_Q}, "criteria": NARRATION_CRITERIA}
        return jev.ask(state, q, timeout=20)

    with ThreadPoolExecutor(5) as ex:
        results = list(ex.map(ask_batch, range(0, len(items), BATCH)))
    if not all(results):
        return
    answers, usage, ms = {}, {"input_tokens": 0, "output_tokens": 0}, 0
    for a, u, t in results:
        answers.update(a)
        for k in usage:
            usage[k] += u.get(k, 0)
        ms = max(ms, t)
    kept = [i for i in range(len(items))
            if answers[f"keep::{i}"]["noul"] >= KEEP_THRESHOLD and answers[f"narr::{i}"]["noul"] < 0.5]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    lines = [f"- [{items[i]['role']}] {items[i]['text']}" for i in kept]
    (OUT_DIR / f"{event['session_id']}.md").write_text("\n".join(lines))
    saved = [{**items[i], "keep": round(answers[f"keep::{i}"]["noul"], 3)} for i in kept]
    pre_ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
    (OUT_DIR / f"{event['session_id']}.json").write_text(json.dumps({"pre_ts": pre_ts, "items": saved}, ensure_ascii=False))
    jev.log("compact", {"stage": "pre", "session": event["session_id"], "trigger": event.get("trigger"),
                        "candidates": len(items), "kept": len(kept), "ms": ms, "tokens": usage})


def native_summary(transcript, after=""):
    """Último resumo nativo com timestamp (UTC) posterior a `after` (o "pre" desta compactação)."""
    text = ""
    try:
        for line in open(transcript):
            if '"isCompactSummary"' in line:
                e = json.loads(line)
                if e.get("isCompactSummary") and (e.get("timestamp") or "")[:19] >= after:
                    c = (e.get("message") or {}).get("content")
                    text = c if isinstance(c, str) else "".join(b.get("text", "") for b in c or [] if isinstance(b, dict))
    except Exception:
        pass
    return text


def load_items(sid):
    fj = OUT_DIR / f"{sid}.json"
    if not fj.exists():
        return [], ""
    data = json.loads(fj.read_text())
    if isinstance(data, list):  # formato antigo, sem pre_ts nem nota
        return data, ""
    return data["items"], data.get("pre_ts", "")


def cap(items):
    """Até MAX_CHARS, escolhendo pelos de maior "keep"; devolve na ordem original da conversa."""
    order = sorted(range(len(items)), key=lambda i: -items[i].get("keep", 0))
    chosen, total = set(), 0
    for i in order:
        n = len(items[i]["text"]) + 16
        if total + n > MAX_CHARS:
            continue
        chosen.add(i)
        total += n
    return [items[i] for i in sorted(chosen)]


def complement(sid, transcript, wait=0.0):
    """Delta contra o resumo desta compactação, já com teto. Devolve (body, info) ou (None, info) se não há resumo."""
    items, pre_ts = load_items(sid)
    if not items:
        return "", {"items": 0}
    deadline = time.time() + wait
    resumo = native_summary(transcript, pre_ts)
    while not resumo and time.time() < deadline:
        time.sleep(0.5)
        resumo = native_summary(transcript, pre_ts)
    if not resumo:
        return None, {"items": len(items)}
    kept, usage = delta(items, resumo)
    if kept is None:
        return None, {"items": len(items), "erro": "api"}
    final = cap(kept)
    body = "\n".join(f"- [{it['role']}] {it['text']}" for it in final)
    (OUT_DIR / f"{sid}.delta.md").write_text(body)
    return body, {"items": len(items), "delta": len(kept), "final": len(final), "tokens": usage}


def context_block(body):
    return ("<pre_compact_complemento>\nTrechos literais de antes da compactação que o resumo acima não cobre "
            "(decisões, ressalvas, IDs, valores, pendências), escolhidos pelo Jev. Se algum trecho contradiz o resumo, "
            "vale o resumo:\n" + body + "\n</pre_compact_complemento>")


def resolve_pending(sid, transcript):
    """Chamado pelo pending_hook na 1ª mensagem depois da compactação. Devolve o bloco a injetar ou ""."""
    pend = OUT_DIR / f"{sid}.pending"
    if not pend.exists():
        return ""
    pend.unlink(missing_ok=True)
    body, info = complement(sid, transcript)
    mode = hook_mode()
    jev.log("compact", {"stage": "pending", "mode": mode, "session": sid, "source": "delta" if body is not None else "sem_resumo",
                        "chars": len(body or ""), **info})
    return context_block(body) if body and mode == "live" else ""


def delta(items, resumo):
    """Mantém só os trechos que trazem algo que o resumo nativo não cobre."""
    def ask_batch(start):
        q = {f"novo::{i}": {"type": "noul", "instructions": {"trecho": f"[{items[i]['role']}] {items[i]['text']}", "question": DELTA_Q}}
             for i in range(start, min(start + BATCH, len(items)))}
        return jev.ask({"resumo": resumo}, q, timeout=8)
    with ThreadPoolExecutor(5) as ex:
        results = list(ex.map(ask_batch, range(0, len(items), BATCH)))
    if not all(results):
        return None, {}
    answers, usage = {}, {"input_tokens": 0}
    for a, u, _ in results:
        answers.update(a)
        usage["input_tokens"] += u.get("input_tokens", 0)
    return [it for i, it in enumerate(items) if answers[f"novo::{i}"]["noul"] >= DELTA_THRESHOLD], usage


def post(event):
    sid = event["session_id"]
    if not (OUT_DIR / f"{sid}.json").exists():
        return
    body, info = complement(sid, event.get("transcript_path") or "", wait=POST_WAIT)
    mode = hook_mode()
    if body is None:  # resumo ainda não gravado: o pending_hook resolve na próxima mensagem
        (OUT_DIR / f"{sid}.pending").write_text("")
        jev.log("compact", {"stage": "post", "mode": mode, "session": sid, "source": "pendente", **info})
        return
    jev.log("compact", {"stage": "post", "mode": mode, "session": sid, "source": "delta", "chars": len(body), **info})
    if mode != "live" or not body:
        return
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": context_block(body)}}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        ev = json.load(sys.stdin)
        {"pre": pre, "post": post}[sys.argv[1]](ev)
    except Exception as e:
        jev.log("errors", {"hook": "compact", "error": str(e)[:300]})
