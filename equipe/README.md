# Kit de equipe: painel, dashboard e base do departamento

Para escritórios em que várias pessoas usam o Claude Code no mesmo tipo de trabalho, com arquivos numa pasta de rede. Monta as três camadas do [harness](../guias/harness-tres-camadas.md) para cada departamento.

**Testado em:** montado para um escritório de contabilidade (Windows, unidade de rede). Ainda **não comprovado em uso contínuo**: o painel carregando da rede e as sessões dos colaboradores gravando no dashboard não foram medidos.

| Peça | O que faz |
|---|---|
| `painel-equipe/` | Mod do Claude Code que abre ao lado da conversa: escolhe o departamento, reconhece o tipo de tarefa pela pasta, oferece ações prontas, registra aprendizados e feedback, e atualiza o dashboard |
| `dashboard/modelo-dashboard.html` | Dashboard de tarefas compartilhado (página do Claude com banco de dados): tarefas, rotinas com frequência, previsão do mês e rascunho de e-mail ao cliente |
| `modelos/INSTALAR.md` | Guia que o Claude da máquina de cada colaborador segue para instalar o painel |
| `modelos/DASHBOARD.md` | Guia para publicar o dashboard de um departamento, uma vez |
| `modelos/departamento/` | Pastas da base do Claude: tipos de tarefa, aprendizados (entrada e aprovados) e feedback |
| `gerar_kit.py` | Junta tudo com os dados do cliente numa pasta pronta para copiar na rede |

## Montar para um cliente

1. Copie `cliente.exemplo.json` para fora do repositório (ex.: a pasta do cliente) e preencha: nome do escritório, quem chamar quando a rede falhar, pasta de rede, tipo de clientes que o escritório atende, logo (opcional) e departamentos.
2. Gere:
   ```bash
   python3 gerar_kit.py /caminho/cliente.json /caminho/saida
   ```
3. Copie a pasta `saida` para a rede (ex.: `Z:\CLAUDE`).
4. Em cada máquina, o colaborador abre o Claude Code e pede: *"Siga o Z:\CLAUDE\_plugin\INSTALAR.md"*.
5. Uma pessoa por departamento publica o dashboard com o `DASHBOARD.md`.

## Antes de entregar

- **Identidade visual:** o dashboard sai com cores e fontes neutras. Troque os tokens no topo do `modelo-dashboard.html` pelos do cliente e confira o contraste (WCAG AA) nos temas claro e escuro.
- **Tipos de tarefa:** o kit sai sem nenhum. Eles nascem do trabalho real, pelo botão "Criar o painel deste tipo de tarefa", e quem revisa os aprova.
- **Dados pessoais:** as regras do painel proíbem copiar nome de funcionário de cliente, CPF, salário e folha para aprendizados, feedback ou dashboard. Repita essa regra no `CLAUDE.md` de cada departamento.

## Desenvolvimento do painel

```bash
claude plugin validate painel-equipe
claude plugin test painel-equipe
```
