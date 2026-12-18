#!/usr/bin/env python3
"""Auditoria das skills instaladas com o Jev. Só gera relatório; não altera nenhuma skill.

Para cada skill, o trecho do corpo do SKILL.md vira o "pedido" e o Jev escolhe na lista de
descrições curtas (a mesma que o Claude vê). Se a skill não escolhe a si mesma com folga,
a descrição está fraca ou colide com outra. Também dá nota à clareza de cada descrição.

Uso: python3 skill_audit.py  ->  ~/.claude/jev/skill-audit.md
"""
import collections, json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import jev_client as jev
import roster

CLARITY = [
    "Vaga: não dá para saber o que a skill faz nem quando usar.",
    "Diz o que faz, mas não quando usar (sem gatilhos ou situações).",
    "Diz o que faz e quando usar, mas se sobrepõe a temas genéricos sem delimitar o que fica de fora.",
    "Clara e delimitada: o que faz, quando usar e quando não usar (ou qual skill usar no lugar).",
]


def judge(name, skills):
    s = skills[name]
    q = {
        "which": {"type": "choice", "instructions": "Qual skill do assistente é a mais adequada para atender `request`?",
                  "criteria": {k: v["short"] for k, v in skills.items()}},
        "clarity": {"type": "score", "instructions": "Quão bem `description` permite a um assistente decidir quando usar esta skill e quando não usar?",
                    "criteria": CLARITY},
    }
    r = jev.ask({"request": s["excerpt"] or s["desc"], "description": s["desc"]}, q, timeout=30)
    if not r:
        return name, None
    a, usage, _ = r
    probs = a["which"]["probabilities"]
    rivals = sorted(((k, p) for k, p in probs.items() if k != name), key=lambda x: -x[1])[:2]
    return name, {"self": probs.get(name, 0), "rivals": rivals, "clarity": a["clarity"]["score"], "tokens": usage.get("input_tokens", 0)}


def main():
    skills = roster.load()
    with ThreadPoolExecutor(6) as ex:
        res = dict(ex.map(lambda n: judge(n, skills), skills))
    ok = {k: v for k, v in res.items() if v}
    tokens = sum(v["tokens"] for v in ok.values())

    # Mesma skill instalada em mais de um lugar (local, plugin, anthropic-skills).
    base = collections.defaultdict(list)
    for k in skills:
        base[k.split(":")[-1]].append(k)
    dups = {b: v for b, v in base.items() if len(v) > 1}

    # Pares que se roubam mutuamente = colisão de gatilho.
    pairs = collections.defaultdict(float)
    for k, v in ok.items():
        for r, p in v["rivals"]:
            if p >= 0.15:
                pairs[tuple(sorted((k, r)))] += p

    L = ["# Auditoria de skills (Jev)", "",
         f"{len(ok)}/{len(skills)} skills avaliadas · {tokens:,} tokens de entrada no Jev.", "",
         "**self** = probabilidade de o Jev escolher a própria skill a partir do conteúdo dela. "
         "Abaixo de 0,5 indica que a descrição não representa a skill ou colide com outra. "
         "**clareza** = nota de 0 a 3 da descrição.", "",
         "## 1. Instaladas em duplicidade", ""]
    L += [f"- `{b}`: {', '.join(f'`{x}`' for x in v)}" for b, v in sorted(dups.items())] or ["- nenhuma"]
    L += ["", "## 2. Pares que competem pelo mesmo pedido", "", "| Par | Peso |", "|---|---|"]
    L += [f"| `{a}` × `{b}` | {w:.2f} |" for (a, b), w in sorted(pairs.items(), key=lambda x: -x[1])[:25]]
    L += ["", "## 3. Todas as skills (pior primeiro)", "", "| Skill | self | clareza | Rival principal |", "|---|---|---|---|"]
    for k, v in sorted(ok.items(), key=lambda x: (x[1]["self"], x[1]["clarity"])):
        rival = f"`{v['rivals'][0][0]}` {v['rivals'][0][1]:.2f}" if v["rivals"] else "-"
        L.append(f"| `{k}` | {v['self']:.2f} | {v['clarity']:.1f} | {rival} |")
    failed = [k for k, v in res.items() if not v]
    if failed:
        L += ["", f"Falharam (API): {', '.join(failed)}"]
    out = jev.JEV_DIR / "skill-audit.md"
    out.write_text("\n".join(L) + "\n")
    print(out, "|", len(ok), "ok |", len(failed), "falhas |", tokens, "tokens")


if __name__ == "__main__":
    main()
