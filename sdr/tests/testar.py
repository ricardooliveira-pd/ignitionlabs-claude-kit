"""Testes das travas. Uso: python3 sdr/tests/testar.py (precisa de openpyxl)."""
import subprocess,sys,tempfile,json,shutil,importlib.util
from pathlib import Path
from datetime import date,timedelta
from openpyxl import load_workbook
sc=str(Path(__file__).resolve().parent.parent/'skill/sdr-comercial/scripts/sdr.py'); T=Path(tempfile.mkdtemp())/'sdr'
sp=importlib.util.spec_from_file_location("s",sc); sys.dont_write_bytecode=True; m=importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
f=0
def ck(n,c,x=""):
    global f
    if not c: f+=1
    print("ok  " if c else "FALHA",n,x if not c else "")
sim=["SAIR","sair, por favor","Sair.","Me tire da lista","me tira dessa lista por favor","Não quero mais receber e-mails","Favor remover meu e-mail","Podem parar de enviar mensagens?","Não temos interesse, obrigado.","Não, obrigado","Por favor não me escreva mais","Descadastrar","Peço que excluam nossos dados","remova-me","Não envie mais","Não entre mais em contato","Pare de me mandar e-mail","nao tenho interesse","Olá,\nnão desejo receber\ncontatos."]
nao=["Tenho interesse, pode me ligar?","Obrigado! Podemos conversar terça?","Não enviou o anexo, pode mandar de novo?","Quanto custa?","Não recebi o catálogo","Não sou eu quem cuida disso, fale com a Ana","Estou de férias até dia 10","Podem enviar mais informações?","Vamos parar a linha antiga e lançar outra, me conte mais",
"Tenho interesse!\n\nDe: Empresa <a@b.com>\nSe preferir não receber mais mensagens, responda SAIR","Gostei.\nEm seg., 5 de jan. de 2027 às 10:00, Fulano <a@b.com> escreveu:\n> responda SAIR"]
for t in sim: ck("sair: "+t[:40],m.detectar(t)[0])
for t in nao: ck("não sair: "+t[:40],not m.detectar(t)[0])
ck("alerta",m.detectar("Vou denunciar por spam")[1])
def r(*a): 
    p=subprocess.run([sys.executable,sc,"--pasta",str(T),*a],capture_output=True,text=True); return p.returncode,p.stdout+p.stderr
ck("criar",r("criar")[0]==0); ck("recriar mantém","mantida" in r("criar")[1])
b=dict(empresa="A",site="https://www.a.com.br",motivo="m",fonte="https://a.com.br/n",email="c@a.com.br",origem_email="https://a.com.br/c")
j=T/"x.json"
def add(l): j.write_text(json.dumps(l)); return r("adicionar",str(j))[1]
r("bloquear","cliente.com.br","cliente")
o=add([b,{**b,"empresa":"dup"},{**b,"empresa":"semfonte","fonte":"","site":"b.com","email":""},{**b,"empresa":"cli","site":"https://loja.cliente.com.br","email":"x@cliente.com.br"},{**b,"empresa":"=1+1","site":"f.com","email":"f@f.com"},{**b,"empresa":"so","site":"g.com","email":"g@g.com","origem_email":""}])
ck("adicionar: só 2","incluído: 2 de 6" in o,o)
ck("não aprovado é recusado",r("liberar","c@a.com.br")[0]==2)
ck("agente não aprova",r("etapa","c@a.com.br","Aprovado")[0]==2)
def cel(e,**k):
    w=load_workbook(T/"sdr.xlsx"); c=w["Contatos"]
    for l in range(2,c.max_row+1):
        if c.cell(l,8).value==e:
            for q,v in k.items(): c.cell(l,int(q[1:])).value=v
            z=[x.value for x in c[l]]
    w.save(T/"sdr.xlsx"); return z
ck("fórmula vira texto",load_workbook(T/"sdr.xlsx")["Contatos"]["A3"].data_type=="s")
cel("c@a.com.br",c10="Aprovado"); ck("aprovado libera",r("liberar","c@a.com.br")[0]==0)
(T/"~$sdr.xlsx").touch(); ck("Excel aberto recusa",r("rascunho","c@a.com.br")[0]==2); (T/"~$sdr.xlsx").unlink()
ck("rascunho",r("rascunho","c@a.com.br")[0]==0); ck("rascunho duplo recusado",r("rascunho","c@a.com.br")[0]==2)
ck("enviado",r("enviado","c@a.com.br",str(date.today()))[0]==0); ck("retomada cedo recusada",r("liberar","c@a.com.br")[0]==2)
cel("c@a.com.br",c13=date.today()-timedelta(6)); ck("retomada após 5 dias",r("liberar","c@a.com.br")[0]==0)
cel("c@a.com.br",c11=3); ck("máximo de contatos",r("liberar","c@a.com.br")[0]==2); cel("c@a.com.br",c11=1)
(T/"configuracao.json").write_text('{"rascunhos_por_dia":1}'); ck("limite diário",r("liberar","c@a.com.br")[0]==2); (T/"configuracao.json").unlink()
r("bloquear","c@a.com.br","pediu"); ck("bloqueado não recebe",r("liberar","c@a.com.br")[0]==2 and r("liberar","c@a.com.br","--resposta")[0]==2)
ck("etapa não reabre",r("etapa","c@a.com.br","Interessado")[0]==2)
ck("gmail inteiro não bloqueia",r("bloquear","gmail.com","x")[0]==2)
ck("entrada","INCLUÍDO" in add([{"email":"z@gmail.com","etapa":"Entrada"}])); ck("resposta liberada",r("liberar","z@gmail.com","--resposta")[0]==0)
(T/"entrada.txt").write_text("me tire da lista"); ck("entrada.txt lido e apagado",r("detectar","entrada.txt")[1].startswith("SAIR") and not (T/"entrada.txt").exists()); ck("outros arquivos ficam",j.exists())
print(r("resumo")[1]); print("FALHAS:",f)
shutil.rmtree(T.parent)
sys.exit(bool(f))
