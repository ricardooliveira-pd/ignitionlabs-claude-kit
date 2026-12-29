# Catálogo

Cada peça do kit numa linha de decisão. **Testado em** diz onde a peça já rodou de verdade. Fora disso, trate como não comprovado.

| Peça | Resolve | Pré-requisitos | Testado em | Custo | Risco |
|---|---|---|---|---|---|
| [Obsidian + NotebookLM](guias/obsidian-notebooklm.md) | Base de conhecimento em Markdown que o Claude lê direto, com o NotebookLM respondendo sobre ela com citação da nota de origem | Obsidian, `uv`, conta Google, Claude Code | macOS | Gratuito (NotebookLM gratuito: até 50 fontes por notebook) | Médio: usa uma API **não oficial** do NotebookLM, que pode quebrar quando o Google muda o site |
| [Jev · apoio ao /compact](jev/README.md#1-apoio-ao-compact) | Conversa longa perde decisões, IDs e pendências quando o Claude Code compacta o histórico | Claude Code, Python 3, chave TypeSafe | macOS | API paga da TypeSafe, por chamada (ver typesafe.ai) | Baixo: só copia trechos literais da conversa; se a API falhar, não faz nada |
| [Jev · auditoria de skills](jev/README.md#2-auditoria-de-skills) | Muitas skills instaladas, com descrições vagas ou que competem entre si | Claude Code, Python 3, chave TypeSafe | macOS | Uma rodada de API por auditoria | Baixo: só gera um relatório, não altera skill |
| [Jev · skill usar-jev](jev/skill/usar-jev/SKILL.md) | O Claude usa o Jev mal: pergunta errada, critério misturado, confia em resposta de baixa confiança | Claude Code; chave TypeSafe só para usar o Jev | Regras tiradas de testes medidos (macOS) | Gratuito (a skill); o Jev é pago por uso | Nenhum: é instrução |
| [Jev · conector MCP](jev/conector-mcp.md) | Usar os julgamentos do Jev no Claude do navegador, do celular e no Claude Code | Conta na Vercel, chave TypeSafe, plano do Claude que aceite conector personalizado | A confirmar (ver o guia) | Vercel (o plano gratuito Hobby é só para uso não comercial) + API TypeSafe | Médio: é um servidor na internet; precisa de token e limite de requisições |
| [CLAUDE.md e memória](guias/claude-md-e-memoria.md) | O Claude esquece o combinado, repete erros ou carrega instruções demais | Claude Code | — | Gratuito | Nenhum: é guia, não instala nada |
| [Harness em três camadas](guias/harness-tres-camadas.md) | Equipe usando o Claude sem procedimento comum, com risco de misturar dados pessoais e conhecimento | — | Desenhado para um escritório de contabilidade | Gratuito | Nenhum: é guia |
| [Mod task-board](mods/README.md) | Listas de tarefas longas que se perdem na conversa | Claude Code | macOS | Gratuito; plano por tarefa usa a API TypeSafe (opcional) | Baixo: só mostra e registra; pede permissão a cada ferramenta |
| [Mod memory-lens](mods/README.md) | Não saber quais memórias, notas e skills o Claude usou | Claude Code | macOS | Gratuito | Baixo: só lê o que já aconteceu na conversa |
| [Kit de equipe](equipe/README.md) | Vários colaboradores no mesmo tipo de trabalho, com arquivos na rede | Claude Code em cada máquina, pasta de rede, Python 3 para gerar | Montado para um escritório (Windows); não comprovado em uso contínuo | Gratuito | Médio: muda o `settings.json` de cada máquina e depende da rede |
| [Agente SDR](sdr/README.md) | Contatos que chegam sem resposta rápida e prospecção feita sem método, sem fonte e sem controle de quem pediu para sair | Claude com Cowork, Microsoft 365 ou Gmail, uma pessoa para revisar e enviar | macOS, com dados fictícios; não testado com caixa de e-mail real | Plano pago do Claude | Médio: lê e-mails e trata dados de contato. O envio precisa ficar bloqueado no conector |
| [Atendimento por WhatsApp](atendimento-whatsapp/README.md) | Responder clientes pelo WhatsApp com IA, com a equipe acompanhando, aprovando e assumindo as conversas | Node.js 26, Claude Code; Docker e número secundário (OpenWA) ou conta na Meta (API oficial) | macOS, com dados fictícios. OpenWA com número real, em poucas mensagens; API oficial só com simulação | Uso do Claude; na API oficial, preços da Meta | Alto com o OpenWA: não é oficial e o número pode ser bloqueado. Versão de teste, sem senha |

## Como escolher

- **Começar pelo que dói.** O Claude esquece o combinado em conversa longa → apoio ao /compact. Informação espalhada e difícil de achar → Obsidian + NotebookLM.
- **Dados pessoais de terceiros** (folha, CPF, processos) não entram no Obsidian nem no NotebookLM. Essas peças são para conhecimento de método, não para dados de trabalho.
- **Peças com Jev** pedem uma chave TypeSafe. Sem ela, não recomende. Com qualquer peça do Jev, instale também a skill `usar-jev`.
- **Equipe com arquivos na rede:** comece pelo guia do harness e só depois o kit de equipe.
- **Os guias** (CLAUDE.md e memória, harness) servem para qualquer pessoa e não instalam nada: são um bom primeiro passo.
