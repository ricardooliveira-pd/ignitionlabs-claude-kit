#!/usr/bin/env python3
"""Hook UserPromptSubmit: entrega o complemento do /compact que ficou pendente.

Às vezes o SessionStart(compact) roda antes de o resumo novo estar gravado. Nesse caso o compact_hook
deixa compact/<sessão>.pending, e este hook faz a comparação na 1ª mensagem depois da compactação.
Sem pendência, sai sem fazer nada nem chamar a API.
"""
import json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import jev_client as jev


def main():
    try:
        event = json.load(sys.stdin)
    except Exception:
        return
    try:
        import compact_hook
        ctx = compact_hook.resolve_pending(event.get("session_id") or "", event.get("transcript_path") or "")
    except Exception as e:
        jev.log("errors", {"hook": "pending", "error": str(e)[:300]})
        return
    if ctx:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": ctx}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
