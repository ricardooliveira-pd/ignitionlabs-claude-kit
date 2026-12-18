# Mods do Claude Code

Mods mudam a interface do Claude Code: uma faixa acima do prompt, um painel ao lado da conversa, um comando novo.

**Testado em:** macOS, Claude Code no app desktop e no terminal.

| Mod | O que faz | Comando | Precisa de |
|---|---|---|---|
| [`task-board`](task-board/) | Quadro de tarefas acima do prompt. Quando a pessoa passa uma lista de tarefas, o Claude registra no quadro, segue a ordem (que a pessoa pode mudar no quadro), anota o que fez em cada uma e gera um resumo exportável no fim | `/tarefas` | Opcional: chave TypeSafe, para sugerir um plano por tarefa. Sem ela, usa uma regra local |
| [`memory-lens`](memory-lens/) | Painel que mostra quais memórias, notas do Obsidian e skills o Claude usou na conversa, sem gastar tokens | `/lente` | Nada. Lê a lista de vaults do próprio Obsidian |

## Instalar

1. Copie a pasta do mod para `~/.claude/mods/<mod>`.
2. Em `~/.claude/settings.json`, dentro de `"env"`, aponte `CLAUDE_CODE_PLUGIN_DIRS` para a **pasta do próprio mod** (a que tem `.claude-plugin/plugin.json`), não para `~/.claude/mods`. Vários mods vão separados por `:` (macOS/Linux) ou `;` (Windows). Faça cópia de segurança do arquivo antes.
   ```json
   { "env": { "CLAUDE_CODE_PLUGIN_DIRS": "/Users/<voce>/.claude/mods/task-board:/Users/<voce>/.claude/mods/memory-lens" } }
   ```
3. Abra uma conversa nova. O mod não aparece na conversa em que foi instalado.

## Bom saber

- O comando do mod **não aparece** na lista de sugestões ao digitar `/` no app desktop, mas funciona digitado por inteiro.
- O `task-board` dá ferramentas ao Claude, e cada chamada pede permissão. Para não ser interrompido, adicione a regra de permissão `mcp__task-board__*`.
- Um mod não consegue pôr cartões no painel lateral nativo do app. Os lugares disponíveis são a faixa acima do prompt e um painel próprio.

## Verificar

```bash
claude plugin validate mods/task-board
claude plugin test mods/task-board
```
