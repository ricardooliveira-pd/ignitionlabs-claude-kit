# Painel de atendimento com IA

Código do [guia de instalação](../README.md). Não usa bibliotecas externas. A empresa, os pedidos, os produtos e a agenda são fictícios.

| Arquivo | O que faz |
|---|---|
| `textos/` | Voz, fatos, funções (atendimento e SDR) e instruções. Também se editam no painel |
| `ferramentas.mjs` | O que a IA consulta ou faz. Vem com dados fictícios |
| `agente.mjs` | Decide, usa ferramentas e transfere para a equipe |
| `ia.mjs` | Conexão com o modelo, pelo Claude Code instalado no computador |
| `canal.mjs` | Escolhe o canal: simulado, OpenWA ou API oficial |
| `contatos.mjs` | Lista de telefones, mensagens repetidas e registro |
| `openwa.mjs`, `openwa/` | Conexão com o OpenWA e configuração do Docker |
| `meta.mjs`, `oficial/` | Conexão com a API oficial da Meta |
| `servidor.mjs`, `publico/` | O painel |
| `banco.mjs`, `dados/` | Conversas gravadas neste computador |

## Testes

Nenhum destes testes envia mensagem pelo WhatsApp. Todos usam o Claude de verdade.

| Comando | O que testa |
|---|---|
| `node testes/canal-openwa.mjs` | Canal OpenWA, com um OpenWA falso. Precisa de `openwa/.env` |
| `node testes/canal-oficial.mjs` | Canal da API oficial, com uma Meta falsa |
| `node testes/rodar-cenarios.mjs` | Oito conversas simuladas. Precisa do painel aberto e grava as conversas nele |
