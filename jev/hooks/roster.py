"""Monta a lista de skills instaladas (locais, plugins habilitados e anthropic-skills sincronizadas).

Cache em roster.json, refeito quando algum SKILL.md muda.
"""
import json, re
from pathlib import Path

HOME = Path.home() / ".claude"
CACHE = HOME / "jev" / "roster.json"
DESC_CHARS = 350  # descrição curta usada na lista ampla (o que o Claude também vê)


def _frontmatter(text):
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", text, re.S)
    if not m:
        return {}, text
    fm, body = m.groups()
    out, key, buf = {}, None, []
    for line in fm.splitlines():
        km = re.match(r"^([A-Za-z_-]+):\s*(.*)$", line)
        if km and not line.startswith((" ", "\t")):
            if key:
                out[key] = " ".join(buf).strip()
            key, val = km.groups()
            buf = [] if val.strip() in ("|", ">", "|-", ">-") else [val.strip().strip("'\"")]
        elif key:
            buf.append(line.strip())
    if key:
        out[key] = " ".join(buf).strip()
    return out, body


def _enabled_plugins():
    try:
        s = json.loads((HOME / "settings.json").read_text())
        return {k.split("@")[0] for k, v in s.get("enabledPlugins", {}).items() if v}
    except Exception:
        return set()


def _sources():
    """(nome_exposto, caminho) de cada SKILL.md, uma versão por skill."""
    found = {}
    for p in (HOME / "skills").glob("*/SKILL.md"):
        found[p.parent.name] = p
    for p in sorted((HOME / "skills" / "synced").glob("**/SKILL.md"), key=lambda x: x.stat().st_mtime):
        found[f"anthropic-skills:{p.parent.name}"] = p  # a mais recente vence
    enabled = _enabled_plugins()
    for p in sorted((HOME / "plugins" / "cache").glob("*/*/*/skills/*/SKILL.md"), key=lambda x: x.stat().st_mtime):
        plugin = p.parts[-5]
        if plugin in enabled:
            found[f"{plugin}:{p.parent.name}"] = p
    return found


def load():
    src = _sources()
    stamp = max((p.stat().st_mtime for p in src.values()), default=0)
    try:
        cached = json.loads(CACHE.read_text())
        if cached["stamp"] == stamp and len(cached["skills"]) == len(src):
            return cached["skills"]
    except Exception:
        pass
    skills = {}
    for name, p in sorted(src.items()):
        fm, body = _frontmatter(p.read_text(errors="ignore"))
        paras = [b.strip() for b in body.split("\n\n") if b.strip() and not b.strip().startswith("#")]
        desc = fm.get("description") or (paras[0] if paras else name)
        skills[name] = {"desc": desc, "short": desc[:DESC_CHARS], "excerpt": body.strip()[:700], "path": str(p)}
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({"stamp": stamp, "skills": skills}, ensure_ascii=False))
    return skills


if __name__ == "__main__":
    s = load()
    print(len(s), "skills")
    for k, v in s.items():
        print(f"- {k}: {v['short'][:90]}")
