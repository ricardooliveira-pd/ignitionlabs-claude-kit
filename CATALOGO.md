# Catálogo

Cada peça do kit numa linha de decisão. **Testado em** diz onde a peça já rodou de verdade. Fora disso, trate como não comprovado.

| Peça | Resolve | Pré-requisitos | Testado em | Custo | Risco |
|---|---|---|---|---|---|
| [Obsidian + NotebookLM](guias/obsidian-notebooklm.md) | Base de conhecimento em Markdown que o Claude lê direto, com o NotebookLM respondendo sobre ela com citação da nota de origem | Obsidian, `uv`, conta Google, Claude Code | macOS | Gratuito (NotebookLM gratuito: até 50 fontes por notebook) | Médio: usa uma API **não oficial** do NotebookLM, que pode quebrar quando o Google muda o site |
| [Jev · apoio ao /compact](jev/README.md#1-apoio-ao-compact) | Conversa longa perde decisões, IDs e pendências quando o Claude Code compacta o histórico | Claude Code, Python 3, chave TypeSafe | macOS | API paga da TypeSafe, por chamada (ver typesafe.ai) | Baixo: só copia trechos literais da conversa; se a API falhar, não faz nada |
| [Jev · auditoria de skills](jev/README.md#2-auditoria-de-skills) | Muitas skills instaladas, com descrições vagas ou que competem entre si | Claude Code, Python 3, chave TypeSafe | macOS | Uma rodada de API por auditoria | Baixo: só gera um relatório, não altera skill |
| [Jev · conector MCP](jev/conector-mcp.md) | Usar os julgamentos do Jev no Claude do navegador, do celular e no Claude Code | Conta na Vercel, chave TypeSafe, plano do Claude que aceite conector personalizado | A confirmar (ver o guia) | Vercel (o plano gratuito Hobby é só para uso não comercial) + API TypeSafe | Médio: é um servidor na internet; precisa de token e limite de requisições |

## Como escolher

- **Começar pelo que dói.** O Claude esquece o combinado em conversa longa → apoio ao /compact. Informação espalhada e difícil de achar → Obsidian + NotebookLM.
- **Dados pessoais de terceiros** (folha, CPF, processos) não entram no Obsidian nem no NotebookLM. Essas peças são para conhecimento de método, não para dados de trabalho.
- **Peças com Jev** pedem uma chave TypeSafe. Sem ela, não recomende.

## Em preparação (ainda não instaláveis)

Não recomende estes itens. Eles só aparecem aqui para a pessoa saber o que vem:

- Guia de `CLAUDE.md` e memória: como escrever instruções que o Claude obedece e quando podar.
- Harness em três camadas: procedimentos, conhecimento do cliente e dados, cada um no seu lugar.
- Painel de departamento e dashboard de tarefas, para equipes no Claude Code.
- Quadro de tarefas acima do prompt (mod do Claude Code).
