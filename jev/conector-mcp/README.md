# jev-mcp

Servidor MCP remoto para o [Jev (TypeSafe)](https://docs.typesafe.ai), na Vercel. Endpoint: `/api/mcp` (HTTP streamable).

## Ferramentas

| Ferramenta | Entradas | Devolve |
| - | - | - |
| `jev_choice` | `state`, `instructions`, `criteria` (objeto JSON em texto), `model?` | opção escolhida, probabilidades, confiança |
| `jev_noul` | `state`, `instructions`, `true_desc?`, `false_desc?`, `model?` | probabilidade de "sim" |
| `jev_score` | `state`, `instructions`, `criteria` (array JSON em texto), `model?` | nota na escala, probabilidades, confiança |

Nomes, entradas e o campo `gated` (`auto` ou `escalate`) seguem o plugin [claude-jev](https://github.com/darwintechlab/claude-openjev) (MIT).

## Proteção e limites

- Exige `Authorization: Bearer <MCP_AUTH_TOKEN>`. Sem o token configurado no servidor, recusa tudo.
- `state` até 60.000 caracteres (acima disso, erro), `instructions` até 4.000, choice com 2 a 32 opções, score com 2 a 10 níveis.
- 30 requisições por minuto por IP, numa regra de rate limit do firewall da Vercel (fica no painel, não no código).
- Logs guardam só ferramenta, tempo e `gated`.

## Limiares de decisão (`gated`)

`auto` quando a confiança atinge o limiar; abaixo disso, `escalate` (uma pessoa ou o Claude decide). O servidor só devolve a recomendação, não executa nada.

| Ferramenta | Variável | Padrão | Faixa | Confiança comparada |
| - | - | - | - | - |
| `jev_choice` | `JEV_THRESHOLD_CHOICE` | 0.75 | 0 a 1 | `confidence` da API |
| `jev_noul` | `JEV_THRESHOLD_NOUL` | 0.75 | 0.5 a 1 | `max(p, 1 - p)`, calculada aqui |
| `jev_score` | `JEV_THRESHOLD_SCORE` | 0.65 | 0 a 1 | `confidence` da API |

Valor inválido (como `75` ou `0,7`) é ignorado, vale o padrão e sai um aviso no log. Na Vercel, a mudança só vale depois de um novo deploy.

**De onde vêm os padrões.** São os do plugin claude-jev, que usa 0.65 para score desde o primeiro commit, sem registrar o motivo. Na [avaliação dos autores](https://github.com/darwintechlab/claude-jev/blob/main/bench/results.md) (`jev-1.13.0`, 18 casos de severidade rotulados por eles):

| Limiar do score | Decide sozinho | Acerto quando decide |
| - | - | - |
| 0.65 | 72% | 76,9% |
| 0.75 | 56% | 90,0% |

Para choice e noul, com 0.75, o acerto foi de 98,1% e 97,5%. A amostra é pequena: valide com os seus casos antes de mexer.

**Os números não são a mesma escala.** A `confidence` do choice depende do número de opções: 0.75 exige probabilidade de 0.875 com 2 opções, 0.833 com 3 e 0.775 com 10. No noul, 0.75 exige probabilidade de 0.75. O score usa [outra fórmula](https://docs.typesafe.ai/confidence), que pesa a distância entre os níveis.

## Variáveis na Vercel

Cadastre as duas em **Production**, como secretas. Nunca coloque os valores no repositório.

| Variável | Valor |
| - | - |
| `TYPESAFE_API_KEY` | chave de console.typesafe.ai |
| `MCP_AUTH_TOKEN` | token gerado por você, com 32 caracteres ou mais |

```bash
openssl rand -hex 32 | tr -d '\n' | pbcopy
```

```bash
vercel env add MCP_AUTH_TOKEN production --sensitive
```

```bash
vercel env add TYPESAFE_API_KEY production --sensitive
```

Guarde o token num gerenciador de senhas: o conector pede o mesmo valor. Mudou uma variável, faça um novo deploy.

## Conectar no Claude

**claude.ai, desktop e celular**

1. No claude.ai, abra Configurações > Conectores > Adicionar conector personalizado.
2. URL: `https://<seu-projeto>.vercel.app/api/mcp`.
3. Em método de entrada, escolha **API key**, envie como **Authorization: Bearer** e cole o token.
4. No celular não precisa adicionar de novo: o conector é da conta.

**Claude Code**

Logado com a mesma conta, o conector aparece sozinho. Para adicionar direto, com o token na área de transferência (ele fica salvo em `~/.claude.json`):

```bash
claude mcp add --transport http --scope user jev https://<seu-projeto>.vercel.app/api/mcp --header "Authorization: Bearer $(pbpaste)"
```

## Desenvolvimento

```bash
npm install
```

```bash
npm run build && npm test
```

O teste usa uma TypeSafe simulada, sem chave. Contra o servidor publicado, defina `MCP_URL` e `MCP_AUTH_TOKEN` e rode `npm run smoke`.

## Deploy

O deploy automático do `main` está desligado em `vercel.json`. Para publicar:

```bash
vercel --prod
```
