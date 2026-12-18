#!/usr/bin/env python3
"""Monta a pasta do kit de equipe de um cliente, pronta para copiar na rede.

Uso:
    python3 gerar_kit.py cliente.json SAIDA

`cliente.json` segue o `cliente.exemplo.json`. A SAIDA espelha a pasta da rede (ex.: Z:\\CLAUDE):

    _plugin/painel-equipe/        o mod, com config/equipe.json do cliente
    _plugin/dashboards/           um dashboard por departamento
    _plugin/INSTALAR.md           guia que o Claude da máquina do colaborador segue
    _plugin/DASHBOARD.md          guia para publicar o dashboard
    <Departamento>/               base do Claude: tipos de tarefa, aprendizados, feedback

Rodar de novo sobrescreve só o que este script gera. Aprendizados e tipos de tarefa criados
pela equipe ficam na rede e não são apagados.
"""
import base64
import json
import shutil
import sys
from pathlib import Path

AQUI = Path(__file__).parent
MODELOS = AQUI / "modelos"


def logo_html(cfg, base):
    """<img> claro e escuro em data URI; sem logo, nada."""
    claro, escuro = cfg.get("logo_claro"), cfg.get("logo_escuro") or cfg.get("logo_claro")
    if not claro:
        return ""

    def uri(p):
        p = (base / p).resolve()
        tipo = "image/svg+xml" if p.suffix.lower() == ".svg" else "image/png"
        return f"data:{tipo};base64," + base64.b64encode(p.read_bytes()).decode()

    alt = cfg["escritorio"]
    return (f'<img class="logo logo-l" src="{uri(claro)}" alt="{alt}">'
            f'<img class="logo logo-d" src="{uri(escuro)}" alt="{alt}">')


def preencher(texto, cfg, departamento=""):
    raiz_win = cfg["raiz"].replace("/", "\\")
    primeiro = next(iter(cfg["departamentos"]))
    for chave, valor in {
        "{{ESCRITORIO}}": cfg["escritorio"],
        "{{SUPORTE}}": cfg["suporte"],
        "{{RAIZ}}": raiz_win,
        "{{DEPARTAMENTO_EXEMPLO}}": primeiro,
        "{{DEPARTAMENTO}}": departamento,
    }.items():
        texto = texto.replace(chave, valor)
    return texto


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    arq_cfg, saida = Path(sys.argv[1]), Path(sys.argv[2])
    cfg = json.loads(arq_cfg.read_text(encoding="utf-8"))
    for campo in ("escritorio", "suporte", "raiz", "clientes", "departamentos"):
        if not cfg.get(campo):
            sys.exit(f"Falta o campo '{campo}' em {arq_cfg}")

    plugin = saida / "_plugin"

    # Painel: o mod sem testes, com a configuração do cliente.
    destino = plugin / "painel-equipe"
    if destino.exists():
        shutil.rmtree(destino)
    shutil.copytree(AQUI / "painel-equipe", destino, ignore=shutil.ignore_patterns("tests", "node_modules", "types-engine"))
    shutil.rmtree(destino / ".claude-plugin" / "types", ignore_errors=True)
    equipe = {k: cfg[k] for k in ("escritorio", "suporte", "raiz", "departamentos")}
    (destino / "config" / "equipe.json").write_text(json.dumps(equipe, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Guias do plugin.
    for nome in ("INSTALAR.md", "DASHBOARD.md"):
        (plugin / nome).write_text(preencher((MODELOS / nome).read_text(encoding="utf-8"), cfg), encoding="utf-8")

    # Dashboards e base de cada departamento.
    modelo = (AQUI / "dashboard" / "modelo-dashboard.html").read_text(encoding="utf-8")
    logo = logo_html(cfg, arq_cfg.parent)
    for nome, dep in cfg["departamentos"].items():
        html = (modelo.replace("__DEPARTAMENTO__", nome).replace("__ESCRITORIO__", cfg["escritorio"])
                .replace("__CLIENTES__", cfg["clientes"]).replace("__LOGO__", logo))
        alvo = plugin / "dashboards" / f"dashboard-{dep['pasta'].lower()}.html"
        alvo.parent.mkdir(parents=True, exist_ok=True)
        alvo.write_text(html, encoding="utf-8")

        base = MODELOS / "departamento"
        for arq in base.rglob("*.md"):
            alvo = saida / dep["pasta"] / arq.relative_to(base)
            alvo.parent.mkdir(parents=True, exist_ok=True)
            alvo.write_text(preencher(arq.read_text(encoding="utf-8"), cfg, nome), encoding="utf-8")

    for p in sorted(saida.rglob("*")):
        if p.is_file() and "painel-equipe" not in p.parts:
            print(p.relative_to(saida))


if __name__ == "__main__":
    main()
