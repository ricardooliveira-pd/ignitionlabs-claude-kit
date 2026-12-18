# Obsidian + NotebookLM + Claude Code

**O que você ganha:** uma base de conhecimento em Markdown (o vault do Obsidian) que o Claude Code lê direto da pasta, e um notebook no NotebookLM alimentado com essa base, que responde perguntas citando a nota de origem.

**Testado em:** macOS. Windows: não testado.

> **Antes de começar:** o vault é para conhecimento de método (procedimentos, decisões, aprendizados). Dados pessoais de terceiros (folha, CPF, processos, nomes de clientes finais) **não** entram no vault nem no NotebookLM.

## 1. Obsidian

1. Instale o Obsidian (obsidian.md) e crie um vault numa pasta local, por exemplo `~/Documents/Base`.
2. Uma ideia por nota; ligue as notas com `[[nome-da-nota]]`.
3. Crie um `CLAUDE.md` na raiz do vault dizendo ao Claude como o vault é organizado (pastas, convenções, o que nunca entra).

O Claude Code lê a pasta normalmente. Não precisa de plugin nem de MCP do Obsidian para isso.

## 2. Ferramenta do NotebookLM (`notebooklm-py`)

O `notebooklm-py` é uma API **não oficial** (projeto `teng-lin/notebooklm-py`). Ela funciona pela sessão do navegador e pode quebrar quando o Google muda o site.

Instale com `uv`, não com `pip`: cada ferramenta fica no próprio ambiente e você escolhe a versão do Python dela.

```bash
# uv, se ainda não tiver
curl -LsSf https://astral.sh/uv/install.sh | sh

# a ferramenta, FIXADA no Python 3.11
uv tool install --python 3.11 "notebooklm-py[browser,cookies]"

# navegador do Playwright dentro do ambiente da própria ferramenta
~/.local/share/uv/tools/notebooklm-py/bin/playwright install chromium
```

**Por que Python 3.11:** o extra `[cookies]` (login usando os cookies do seu navegador) não compilava no Python 3.13 ou mais novo. Com 3.11 esse caminho funciona.

Use o PyPI ou uma versão publicada, nunca a branch `main` do GitHub.

## 3. Skill no Claude Code

```bash
notebooklm skill install
```

## 4. Login (uma vez por computador)

```bash
notebooklm login
notebooklm list
```

Se o navegador da ferramenta abrir com a conta Google errada (comum quando o Chrome tem vários perfis), use os cookies do Chrome e crie um perfil com nome próprio:

```bash
notebooklm login --browser-cookies chrome --account SEU-EMAIL@gmail.com --profile-name trabalho
notebooklm profile switch trabalho
```

- A sessão fica em `~/.notebooklm/`. **Nunca** coloque esse conteúdo (nem o `storage_state.json`) no Git, mesmo em repositório privado: são credenciais da sua conta Google.
- Cada computador faz o próprio login.

## 5. Verificar

```bash
notebooklm doctor
notebooklm auth check --test --json
```

Vale o resultado com `"status": "ok"` **e** `"checks.token_fetch": true`. Sem `--test`, o comando só confere se o arquivo de cookies abre, não se o login ainda funciona.

- Sessão velha: `notebooklm auth refresh`.
- Na falha, olhe a URL final da mensagem de erro. Se ela **não** for `accounts.google.com`, a sessão não expirou: o problema é a conta ou o perfil escolhido, e é aí que o passo 4 com `--browser-cookies` resolve.

## 6. Subir o vault para o NotebookLM

O notebook aceita um número limitado de fontes (50 no plano gratuito), então subir nota por nota não cabe. O que funcionou:

1. **Mescle as notas por pasta**, não por palavra-chave. Os temas se sobrepõem e grupos por palavra ficam ambíguos.
2. Em cada arquivo mesclado, abra cada nota com um cabeçalho e a origem:
   ```markdown
   ## nome-da-nota
   **Origem:** `pasta/nome-da-nota.md`
   ```
   É esse cabeçalho que faz o NotebookLM citar o caminho da nota original na resposta.
3. Gere os mesclados **fora do vault**, numa pasta temporária.
4. Deixe de fora as notas de configuração e de instrução para o Claude (setup, índice, `CLAUDE.md`): como fonte, elas viram ruído.
5. Confira a cobertura: liste todas as notas e as que ficaram sem grupo, para nenhuma sumir sem você ver.
6. Suba, confira e só então remova as fontes antigas:
   ```bash
   notebooklm source list --status preparing
   notebooklm source list --status error
   ```
   Uma fonte que falhou pode ficar parada em `preparing`, e não em `error`.
7. Perto do limite de 50, apague as antigas **antes** de subir as novas.
8. O `--title` do upload nem sempre é aplicado. Depois de subir, corrija com `notebooklm source rename`.

## Dicas

- No zsh, não guarde flags numa variável (`P="-p perfil"; notebooklm $P`), porque o perfil não é passado. Use uma função: `nb(){ notebooklm -p trabalho "$@"; }`.
- Se o Claude Code roda com sandbox, o `notebooklm` precisa rodar fora dele: ele grava em `~/.notebooklm` e acessa os servidores do Google.
