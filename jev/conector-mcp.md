# Jev como conector MCP remoto

Um servidor MCP na Vercel que expõe o Jev ao Claude como três ferramentas. Como o conector fica ligado à conta, a mesma instalação serve ao Claude no navegador, no app desktop, no celular e no Claude Code logado na mesma conta.

> **Código:** a pasta [`conector-mcp/`](conector-mcp/) (Next.js na Vercel). Detalhes técnicos, limiares e testes estão no [README dela](conector-mcp/README.md).

**Testado em:** a confirmar.

## Ferramentas

| Ferramenta | Pergunta | Devolve |
|---|---|---|
| `jev_choice` | Qual destas opções? (2 a 32) | opção escolhida, probabilidades, confiança |
| `jev_noul` | Sim ou não? | probabilidade de "sim" |
| `jev_score` | Que nota nesta escala? (2 a 10 níveis) | nota, probabilidades, confiança |

Cada resposta traz `gated`: `auto` quando a confiança passa do limiar, `escalate` quando uma pessoa (ou o Claude) deve decidir. O servidor só recomenda e não executa nada.

## Cada cliente usa o próprio servidor

Não compartilhe o seu servidor nem o seu token com o cliente. Cada instalação tem a própria conta na Vercel, a própria chave TypeSafe e o próprio token.

## Instalação

1. **Copie a pasta `conector-mcp/`** para um repositório do cliente (ou rode a partir de uma cópia local) e vincule à Vercel com `vercel link`. Antes, confira localmente: `npm ci`, `npm run build` e `npm test` (usa uma TypeSafe simulada, sem chave).
2. **Crie as duas variáveis** em Production, como secretas. Nunca coloque os valores no repositório.

   | Variável | Valor |
   |---|---|
   | `TYPESAFE_API_KEY` | chave do console.typesafe.ai |
   | `MCP_AUTH_TOKEN` | token aleatório com 32 caracteres ou mais |

   ```bash
   openssl rand -hex 32 | tr -d '\n' | pbcopy
   vercel env add MCP_AUTH_TOKEN production --sensitive
   vercel env add TYPESAFE_API_KEY production --sensitive
   ```
   Guarde o token num gerenciador de senhas: o conector pede o mesmo valor.
3. **Publique:** `vercel --prod`. O deploy automático está desligado no `vercel.json`. Mudou uma variável? Faça um novo deploy.
4. **Limite de requisições:** crie no painel da Vercel (Firewall) uma regra de 30 requisições por minuto por IP. Ela fica no painel, não no código.

## Conectar no Claude

**Navegador, desktop e celular**

1. No claude.ai: Configurações > Conectores > Adicionar conector personalizado.
2. URL: `https://<seu-projeto>.vercel.app/api/mcp`.
3. Autenticação: **API key**, enviada como **Authorization: Bearer**, com o token.
4. No celular não precisa adicionar de novo: o conector é da conta.

**Claude Code**

Logado na mesma conta, o conector aparece sozinho. Para adicionar direto, com o token na área de transferência:

```bash
claude mcp add --transport http --scope user jev https://<seu-projeto>.vercel.app/api/mcp --header "Authorization: Bearer $(pbpaste)"
```

O token fica salvo em `~/.claude.json`.

## Proteção

- Sem `Authorization: Bearer <MCP_AUTH_TOKEN>`, o servidor recusa tudo, e também recusa tudo se o token não estiver configurado.
- Limites de entrada: `state` até 60.000 caracteres e `instructions` até 4.000.
- Os logs guardam só a ferramenta, o tempo e o `gated`, nunca o conteúdo.

## Limiares

Ajustáveis por variável de ambiente na Vercel (vale depois de um novo deploy):

| Ferramenta | Variável | Padrão |
|---|---|---|
| `jev_choice` | `JEV_THRESHOLD_CHOICE` | 0.75 |
| `jev_noul` | `JEV_THRESHOLD_NOUL` | 0.75 |
| `jev_score` | `JEV_THRESHOLD_SCORE` | 0.65 |

Os padrões vêm do plugin público `claude-openjev` (MIT), do qual vieram os nomes, as entradas e o gate destas ferramentas (aviso de licença em [`conector-mcp/THIRD-PARTY.md`](conector-mcp/THIRD-PARTY.md)). Valide com casos do cliente antes de mudar.
