# AVALIAR.md · roteiro para o Claude do cliente

> Este arquivo é para o **Claude** que está rodando na máquina do cliente. A pessoa pediu que você avaliasse o que deste kit pode ser aproveitado no ambiente dela.

## Regras durante toda a avaliação

- **Só leitura até o passo 5.** Não instale, não edite configuração, não crie arquivos fora da pasta de trabalho atual.
- **Não leia conteúdo de trabalho do cliente** (planilhas, documentos, e-mails). Para o inventário bastam nomes de pastas, versões e configurações do Claude.
- **Não mostre nem copie chaves, tokens ou senhas.** Se encontrar algum, diga só que ele existe e onde, sem o valor.
- **Não invente.** Se uma informação não aparecer no inventário nem nas respostas, escreva "não sei" na recomendação.
- Fale em português simples. Do outro lado pode estar alguém que não é técnico.

## Passo 1 · Ler o kit

Leia o `README.md` e o `CATALOGO.md` deste repositório. Leia o guia de uma peça só quando ela for candidata.

## Passo 2 · Inventário (somente leitura)

Rode o que se aplicar ao sistema e anote o resultado:

| O quê | macOS / Linux | Windows (PowerShell) |
|---|---|---|
| Sistema | `sw_vers` ou `uname -a` | `[Environment]::OSVersion` |
| Claude Code | `claude --version` | `claude --version` |
| MCPs conectados | `claude mcp list` | `claude mcp list` |
| Instruções globais | existe `~/.claude/CLAUDE.md`? quantas linhas? | existe `$HOME\.claude\CLAUDE.md`? |
| Skills instaladas | `ls ~/.claude/skills` | `dir $HOME\.claude\skills` |
| Mods instalados | valor de `env.CLAUDE_CODE_PLUGIN_DIRS` em `~/.claude/settings.json` | idem em `$HOME\.claude\settings.json` |
| Hooks configurados | chave `hooks` em `~/.claude/settings.json` (só os nomes dos eventos) | idem em `$HOME\.claude\settings.json` |
| Python | `python3 --version` | `python --version` |
| uv | `uv --version` | `uv --version` |
| Node | `node --version` | `node --version` |
| Obsidian | existe `/Applications/Obsidian.app`? | existe `$env:LOCALAPPDATA\Programs\Obsidian`? |

Se um comando falhar, anote "não disponível" e siga em frente.

## Passo 3 · Perguntas para a pessoa

Faça poucas perguntas por vez e espere a resposta:

1. Que tipo de trabalho você faz com o Claude hoje? Dê dois ou três exemplos reais.
2. Onde ficam seus arquivos de trabalho: no computador, numa unidade de rede ou na nuvem (Drive, OneDrive)?
3. Esses arquivos têm dados pessoais de terceiros (clientes, funcionários, processos)?
4. Você usa o Claude também no celular ou no navegador, além do computador?
5. Você já guarda anotações ou base de conhecimento em algum lugar (Obsidian, Notion, Google Docs)?
6. O que mais te incomoda hoje? Por exemplo: o Claude esquece o combinado, repete erros, conversas longas perdem o fio, demora para achar informação.

## Passo 4 · Recomendação

Cruze o inventário e as respostas com o `CATALOGO.md`. Grave na pasta de trabalho atual um arquivo `avaliacao-kit.md` com:

1. **Resumo do ambiente** em até 5 linhas.
2. **Tabela de recomendação:** peça · por que serve para esta pessoa (ligado a uma resposta dela) · pré-requisitos que faltam · esforço (baixo, médio, alto) · risco.
3. **Peças que não valem agora**, com o motivo em uma linha.
4. **Ordem sugerida** de instalação, começando pela de menor risco.
5. **Perguntas em aberto**, se houver.

Se os arquivos tiverem dados pessoais de terceiros, escreva isso no topo e diga quais peças **não** podem tocar essas pastas.

Mostre a tabela na conversa e pergunte quais itens a pessoa quer instalar.

## Passo 5 · Instalação (só com OK)

Para cada item aprovado:

1. Diga o que vai mudar no computador (arquivos, configuração, contas) antes de fazer.
2. Siga o guia da peça. Não improvise passos que o guia não traz.
3. Mudança em `settings.json`: faça uma cópia de segurança antes e mostre a diferença depois.
4. Chaves e logins: a própria pessoa digita. Você nunca recebe nem grava o valor.
5. Rode a verificação que o guia indica e mostre o resultado.

No fim, acrescente ao `avaliacao-kit.md` o que foi instalado, o que ficou pendente e como desfazer cada item.
