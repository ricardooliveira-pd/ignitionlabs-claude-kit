#!/usr/bin/env python3
"""Planilha e travas do SDR. Não envia mensagens e não acessa a internet."""
import argparse, json, os, re, sys, tempfile, unicodedata
from datetime import date, datetime
from pathlib import Path

try:
    from openpyxl import Workbook, load_workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.worksheet.datavalidation import DataValidation
except ImportError:
    sys.exit("Falta a biblioteca openpyxl. Instale com: pip install openpyxl")

COLUNAS = ["Empresa", "Site", "Público", "Motivo do contato", "Fonte (link)", "Contato", "Cargo",
           "E-mail", "Origem do e-mail", "Etapa", "Contatos feitos", "Último rascunho",
           "Último envio", "Incluído em", "Observação"]
CAMPOS = {"empresa": "Empresa", "site": "Site", "publico": "Público", "motivo": "Motivo do contato",
          "fonte": "Fonte (link)", "contato": "Contato", "cargo": "Cargo", "email": "E-mail",
          "origem_email": "Origem do e-mail", "observacao": "Observação"}
ETAPAS = ["Novo", "Aprovado", "Rascunho", "Enviado", "Entrada", "Respondeu", "Interessado",
          "Sem interesse", "E-mail inválido", "Encerrado", "Não contatar"]
PADRAO = {"rascunhos_por_dia": 10, "dias_entre_contatos": 5, "maximo_de_contatos": 3}
GRATUITOS = {"gmail.com", "hotmail.com", "outlook.com", "outlook.com.br", "yahoo.com", "yahoo.com.br",
             "live.com", "icloud.com", "uol.com.br", "bol.com.br", "terra.com.br", "msn.com"}

MODELOS = {
    "empresa.md": "# A empresa\n\n## O que faz\nA PREENCHER\n\n## Oferta principal e próximo passo oferecido\nA PREENCHER\n\n"
                  "## Provas que podem ser citadas\nA PREENCHER\n\n## Quem recebe os interessados\nA PREENCHER\n",
    "publico.md": "# Público\n\n## Prioridade agora\nA PREENCHER\n\n## Ramo, porte e região\nA PREENCHER\n\n"
                  "## Quem decide\nA PREENCHER\n\n## Motivos que valem um contato\nA PREENCHER\n\n## Quem não abordar\nA PREENCHER\n\n## Perguntas para qualificar um contato\nA PREENCHER\n",
    "voz.md": "# Voz\n\n## Quem assina\nA PREENCHER\n\n## Como escrevemos\nA PREENCHER\n\n## Palavras a evitar\nA PREENCHER\n\n"
              "## Exemplos de e-mails bons\nA PREENCHER\n",
    "frases-aprovadas.md": "# Frases aprovadas sobre produtos\n\nO agente só pode usar as frases desta lista, com as mesmas palavras.\n\n"
                           "| Produto | Frase | Aprovada por | Data |\n|---|---|---|---|\n",
}

# Texto sem acento e em minúsculas.
SAIR_LINHA = re.compile(r"^(sair|saia|parar?|pare|remover?|remova|descadastr\w*|cancelar?|cancele|stop|unsubscribe"
                        r"|nao,? obrigad[oa])([ ,.!]*(por favor|pf|pfv|obrigad[oa]|grat[oa]))?[ .!]*$")
SAIR_FRASE = re.compile("|".join([
    r"\bdescadastr\w*", r"\bunsubscribe\b", r"\bopt[- ]?out\b",
    r"\b(me|nos) (tir|remov|retir|exclu)\w*", r"\b(tir|remov|retir|exclu)\w*[- ](me|nos)\b",
    r"\b(tir|remov|retir|exclu|apag|delet)\w* (o |a |os |as )?(meu|minha|meus|minhas|nosso|nossa|nossos|nossas|este|esse) (e-?mail|endereco|contato|nome|dados|cadastro)",
    r"\b(sair|tir\w*|remov\w*|retir\w*|exclu\w*) (d[aeo]|desta|dessa) (sua |vossa )?(lista|base|mailing|cadastro)",
    r"\bnao (me |nos )?(envi|mand|escrev|contat|procur|ligu|perturb|incomod)\w*( mais)?\b(?! (o|a|os|as) (anexo|arquivo|catalogo|proposta))",
    r"\bpar\w* de (me |nos )?(envi|mand|escrev|contat|procur|ligar|perturb|incomod)\w*",
    r"\bnao (quero|queremos|desejo|desejamos|gostaria|gostariamos|autorizo|autorizamos)( de)?( mais)? (receb|ser contat|contato)\w*",
    r"\bnao (tenho|temos|ha) (nenhum )?interesse\b", r"\bsem interesse\b",
    r"\bnao (estou|estamos) interessad\w*",
    r"\bnao (entre|entrem) (mais )?em contato", r"\b(stop|quit) (emailing|contacting|sending)\b", r"\bremove me\b",
]))
ALERTA = re.compile(r"\b(processo judicial|processar|advogad\w*|juridico|denunci\w*|procon|anpd|lgpd|spam|abus\w*)\b")
CITACAO = re.compile(r"^\s*(>|_{5,}|-{3,} ?(mensagem|original)|(de|from|enviado|sent): |em .{5,120}escreveu:|on .{5,120}wrote:)", re.I)


def sem_acento(t):
    t = unicodedata.normalize("NFKD", t.replace("\u00a0", " "))
    return "".join(c for c in t if not unicodedata.combining(c)).lower()


def ler(pasta, arq):
    """Lê o arquivo. entrada.json e entrada.txt da pasta de trabalho são apagados após a leitura."""
    a = Path(arq)
    a = a if a.is_absolute() else pasta / a
    if not a.is_file():
        recusar(f"não encontrei {a}.")
    texto = a.read_text(encoding="utf-8-sig", errors="replace")
    if a.name in ("entrada.json", "entrada.txt") and a.parent.resolve() == pasta.resolve():
        a.unlink()
    return texto


def recusar(msg):
    print("RECUSADO: " + msg)
    sys.exit(2)


def email_ok(v):
    return bool(re.fullmatch(r"[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}", v or ""))


def dominio(v):
    v = (v or "").strip().lower()
    if "@" in v:
        return v.rsplit("@", 1)[1]
    v = re.sub(r"^https?://", "", v).split("/")[0].split("?")[0].split(":")[0]
    return v[4:] if v.startswith("www.") else v


def mesmo_dominio(a, b):
    return a == b or a.endswith("." + b)


def como_data(v):
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    for f in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(str(v or "").strip()[:10], f).date()
        except ValueError:
            pass
    return None


class Planilha:
    def __init__(self, pasta):
        self.arq = pasta / "sdr.xlsx"
        if not self.arq.exists():
            recusar("a planilha não existe. Rode primeiro: criar")
        self.wb = load_workbook(self.arq)
        self.c, self.n = self.wb["Contatos"], self.wb["Não contatar"]
        titulos = [x.value for x in self.c[1]]
        faltam = [t for t in COLUNAS if t not in titulos]
        if faltam:
            recusar("faltam colunas na planilha: " + ", ".join(faltam))
        self.col = {t: titulos.index(t) + 1 for t in COLUNAS}

    def linhas(self):
        return [r for r in range(2, self.c.max_row + 1) if self.get(r, "Empresa") or self.get(r, "E-mail")]

    def get(self, r, t):
        v = self.c.cell(r, self.col[t]).value
        return v.strip() if isinstance(v, str) else v

    def set(self, r, t, v):
        cel = self.c.cell(r, self.col[t])
        cel.value = v
        if isinstance(v, str):
            cel.data_type = "s"  # texto vindo da web nunca vira fórmula
        cel.alignment = Alignment(vertical="top", wrap_text=True)
        if isinstance(v, date):
            cel.number_format = "dd/mm/yyyy"

    def achar(self, email):
        email = email.strip().lower()
        achadas = [r for r in self.linhas() if str(self.get(r, "E-mail") or "").lower() == email]
        if not achadas:
            recusar(f"{email} não está na planilha.")
        if len(achadas) > 1:
            recusar(f"{email} aparece em mais de uma linha. Corrija a planilha.")
        return achadas[0]

    def bloqueado(self, *valores):
        lista = [str(x[0].value).strip().lower() for x in self.n.iter_rows(min_row=2) if x[0].value]
        for v in filter(None, valores):
            v = v.strip().lower()
            for b in lista:
                if ("@" in b and v == b) or ("@" not in b and mesmo_dominio(dominio(v), dominio(b))):
                    return b
        return None

    def salvar(self):
        if (self.arq.parent / ("~$" + self.arq.name)).exists():
            recusar("a planilha está aberta no Excel. Feche o arquivo e tente de novo. Nada foi gravado.")
        fd, tmp = tempfile.mkstemp(suffix=".xlsx", dir=self.arq.parent)
        os.close(fd)
        try:
            self.wb.save(tmp)
            os.replace(tmp, self.arq)
        except PermissionError:
            os.path.exists(tmp) and os.remove(tmp)
            recusar("não consegui gravar. Feche a planilha no Excel e tente de novo.")


def configuracao(pasta):
    cfg = dict(PADRAO)
    arq = pasta / "configuracao.json"
    if arq.exists():
        try:
            cfg.update(json.loads(arq.read_text(encoding="utf-8")))
        except ValueError:
            recusar("configuracao.json está com erro de formato.")
    for k in PADRAO:
        if type(cfg[k]) is not int or cfg[k] < 0:
            recusar(f"o limite {k} precisa ser um número inteiro.")
    return cfg


def criar(pasta):
    (pasta / "contexto").mkdir(parents=True, exist_ok=True)
    (pasta / "rascunhos").mkdir(exist_ok=True)
    for nome, texto in MODELOS.items():
        a = pasta / "contexto" / nome
        a.exists() or a.write_text(texto, encoding="utf-8")
    a = pasta / "configuracao.json"
    a.exists() or a.write_text(json.dumps(PADRAO, indent=2), encoding="utf-8")
    if (pasta / "sdr.xlsx").exists():
        print("A planilha já existia e foi mantida.")
        return
    wb = Workbook()
    c = wb.active
    c.title = "Contatos"
    c.append(COLUNAS)
    n = wb.create_sheet("Não contatar")
    n.append(["E-mail ou domínio", "Motivo", "Data"])
    larguras = [24, 26, 20, 42, 34, 20, 18, 30, 30, 16, 11, 14, 14, 14, 30]
    for ws, larg in ((c, larguras), (n, [36, 40, 14])):
        for i, w in enumerate(larg, 1):
            cel = ws.cell(1, i)
            cel.font = Font(bold=True, color="FFFFFF")
            cel.fill = PatternFill("solid", fgColor="1F3A4D")
            cel.alignment = Alignment(vertical="center", wrap_text=True)
            ws.column_dimensions[cel.column_letter].width = w
        ws.row_dimensions[1].height = 32
        ws.freeze_panes = "B2"
    dv = DataValidation(type="list", formula1='"' + ",".join(ETAPAS) + '"', allow_blank=True)
    c.add_data_validation(dv)
    dv.add("J2:J2000")
    wb.save(pasta / "sdr.xlsx")
    print("Pasta criada: contexto/, rascunhos/, configuracao.json e sdr.xlsx.")


def adicionar(p, pasta, arq):
    try:
        itens = json.loads(ler(pasta, arq))
    except (OSError, ValueError) as e:
        recusar(f"não consegui ler o arquivo JSON ({e}).")
    itens = itens if isinstance(itens, list) else [itens]
    ok = 0
    for it in itens:
        d = {k: str(it.get(k) or "").strip() for k in CAMPOS}
        nome, entrada = d["empresa"] or d["email"] or "(sem nome)", it.get("etapa") == "Entrada"
        falta = [k for k in (("email",) if entrada else ("empresa", "site", "motivo", "fonte")) if not d[k]]
        erro = None
        if falta:
            erro = "falta " + ", ".join(falta)
        elif not entrada and not re.match(r"https?://\S+\.\S+", d["fonte"]):
            erro = "a fonte precisa ser um link"
        elif d["email"] and not email_ok(d["email"]):
            erro = "e-mail com formato inválido"
        elif d["email"] and not entrada and not d["origem_email"]:
            erro = "falta a origem do e-mail"
        elif p.bloqueado(d["email"], d["site"]):
            erro = "está em Não contatar"
        else:
            for r in p.linhas():
                e, s = str(p.get(r, "E-mail") or "").lower(), dominio(str(p.get(r, "Site") or ""))
                if d["email"] and e == d["email"].lower():
                    erro = "e-mail já está na planilha"
                elif not entrada and s and s == dominio(d["site"]) and s not in GRATUITOS:
                    erro = "empresa já está na planilha"
                if erro:
                    break
        if erro:
            print(f"NÃO INCLUÍDO: {nome}: {erro}")
            continue
        r = max(p.linhas(), default=1) + 1
        for k, t in CAMPOS.items():
            p.set(r, t, d[k])
        p.set(r, "Etapa", "Entrada" if entrada else "Novo")
        p.set(r, "Contatos feitos", 0)
        p.set(r, "Incluído em", date.today())
        ok += 1
        print(f"INCLUÍDO: {nome}")
    if ok:
        p.salvar()
    print(f"Total incluído: {ok} de {len(itens)}")


def liberar(p, cfg, email, resposta=False):
    if not email_ok(email):
        recusar("e-mail com formato inválido.")
    b = p.bloqueado(email)
    if b:
        recusar(f"{b} está em Não contatar.")
    if resposta:
        return None
    r = p.achar(email)
    b = p.bloqueado(str(p.get(r, "Site") or ""))
    if b:
        recusar(f"{b} está em Não contatar.")
    for t in ("Motivo do contato", "Fonte (link)"):
        if not p.get(r, t):
            recusar(f"falta preencher: {t}.")
    hoje = date.today()
    feitos_hoje = sum(como_data(p.get(x, "Último rascunho")) == hoje for x in p.linhas())
    if feitos_hoje >= cfg["rascunhos_por_dia"]:
        recusar(f"o limite de {cfg['rascunhos_por_dia']} rascunhos por dia foi atingido.")
    etapa = p.get(r, "Etapa")
    try:
        feitos = int(p.get(r, "Contatos feitos") or 0)
    except ValueError:
        recusar("Contatos feitos precisa ser um número.")
    if feitos >= cfg["maximo_de_contatos"]:
        recusar("o número máximo de contatos foi atingido. Use a etapa Encerrado.")
    if etapa == "Aprovado":
        return r
    if etapa == "Enviado":
        ult = como_data(p.get(r, "Último envio"))
        if not ult:
            recusar("falta a data do último envio.")
        dias = (hoje - ult).days
        if dias < cfg["dias_entre_contatos"]:
            recusar(f"último envio há {dias} dia(s). O mínimo é {cfg['dias_entre_contatos']}.")
        return r
    recusar(f"a etapa é {etapa}. Uma pessoa precisa mudar para Aprovado na planilha.")


def detectar(texto):
    linhas = []
    for l in texto.splitlines():
        if CITACAO.match(l):
            break
        linhas.append(re.sub(r"\s+", " ", sem_acento(l)).strip(" \"'*“”"))
    corpo = " ".join(linhas)
    sair = any(SAIR_LINHA.match(l) for l in linhas) or SAIR_FRASE.search(corpo)
    return bool(sair), bool(ALERTA.search(corpo))


def bloquear(p, valor, motivo):
    valor = valor.strip().lower()
    if "@" not in valor:
        valor = dominio(valor)
        if valor in GRATUITOS or "." not in valor:
            recusar("informe o e-mail completo ou o domínio próprio da empresa.")
    elif not email_ok(valor):
        recusar("e-mail com formato inválido.")
    if not p.bloqueado(valor):
        p.n.append([valor, motivo, date.today()])
        p.n.cell(p.n.max_row, 3).number_format = "dd/mm/yyyy"
    for r in p.linhas():
        if p.bloqueado(str(p.get(r, "E-mail") or ""), str(p.get(r, "Site") or "")):
            p.set(r, "Etapa", "Não contatar")
    p.salvar()
    print(f"BLOQUEADO: {valor}")


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--pasta", required=True)
    s = a.add_subparsers(dest="cmd", required=True)
    s.add_parser("criar"); s.add_parser("resumo")
    s.add_parser("adicionar").add_argument("arquivo")
    s.add_parser("detectar").add_argument("arquivo")
    s.add_parser("listar").add_argument("etapa", nargs="?")
    x = s.add_parser("liberar"); x.add_argument("email"); x.add_argument("--resposta", action="store_true")
    s.add_parser("rascunho").add_argument("email")
    x = s.add_parser("enviado"); x.add_argument("email"); x.add_argument("data")
    x = s.add_parser("etapa"); x.add_argument("email"); x.add_argument("etapa")
    x = s.add_parser("bloquear"); x.add_argument("valor"); x.add_argument("motivo")
    o = a.parse_args()
    pasta = Path(o.pasta).expanduser()
    if o.cmd == "criar":
        return criar(pasta)
    if o.cmd == "detectar":
        sair, alerta = detectar(ler(pasta, o.arquivo))
        print("SAIR" if sair else "NÃO DETECTADO: leia o texto antes de decidir")
        if alerta:
            print("ALERTA: possível reclamação. Avise a pessoa responsável.")
        return
    p = Planilha(pasta)
    if o.cmd == "adicionar":
        adicionar(p, pasta, o.arquivo)
    elif o.cmd == "listar":
        for r in p.linhas():
            if not o.etapa or p.get(r, "Etapa") == o.etapa:
                print(" | ".join(str(p.get(r, t) or "-") for t in ("Empresa", "E-mail", "Etapa", "Motivo do contato", "Fonte (link)")))
    elif o.cmd == "liberar":
        liberar(p, configuracao(pasta), o.email, o.resposta)
        print("LIBERADO")
    elif o.cmd == "rascunho":
        r = liberar(p, configuracao(pasta), o.email)
        p.set(r, "Etapa", "Rascunho"); p.set(r, "Último rascunho", date.today()); p.salvar()
        print("REGISTRADO: rascunho")
    elif o.cmd == "enviado":
        r, d = p.achar(o.email), como_data(o.data)
        if not d or d > date.today():
            recusar("data inválida.")
        if p.get(r, "Etapa") != "Rascunho":
            recusar(f"a etapa é {p.get(r, 'Etapa')}, não Rascunho.")
        p.set(r, "Etapa", "Enviado"); p.set(r, "Último envio", d)
        p.set(r, "Contatos feitos", int(p.get(r, "Contatos feitos") or 0) + 1); p.salvar()
        print("REGISTRADO: enviado")
    elif o.cmd == "etapa":
        if o.etapa in ("Aprovado", "Rascunho", "Enviado", "Não contatar") or o.etapa not in ETAPAS:
            recusar("esta etapa não pode ser definida por aqui.")
        r = p.achar(o.email)
        if p.get(r, "Etapa") == "Não contatar":
            recusar("o contato está em Não contatar.")
        p.set(r, "Etapa", o.etapa); p.salvar()
        print("REGISTRADO: " + o.etapa)
    elif o.cmd == "bloquear":
        bloquear(p, o.valor, o.motivo)
    elif o.cmd == "resumo":
        tot = {}
        for r in p.linhas():
            tot[p.get(r, "Etapa")] = tot.get(p.get(r, "Etapa"), 0) + 1
        for e in ETAPAS:
            if tot.get(e):
                print(f"{e}: {tot[e]}")
        print(f"Total: {sum(tot.values())}")


if __name__ == "__main__":
    main()
