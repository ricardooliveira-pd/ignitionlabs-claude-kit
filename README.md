# Ignition Labs · Claude Kit

Guias, hooks e plugins para organizar o uso do Claude (Claude Code, Cowork, Claude no celular) com **engenharia de contexto**: dar ao Claude, na hora certa, só o que ele precisa para trabalhar bem.

Parte das peças já roda em trabalho real; outras ainda não foram comprovadas em uso. O [catálogo](CATALOGO.md) diz onde cada uma foi testada.

## Como usar com um cliente

1. Na máquina do cliente, abra o Claude Code numa pasta de trabalho.
2. Peça: *"Leia https://github.com/ricardooliveira-pd/ignitionlabs-claude-kit e siga o AVALIAR.md."*
3. O Claude do cliente faz um inventário **somente leitura** do ambiente, faz algumas perguntas e entrega uma recomendação do que vale instalar.
4. Nada é instalado sem um OK explícito, item por item.

## O que tem aqui

| Pasta / arquivo | Conteúdo |
|---|---|
| [`AVALIAR.md`](AVALIAR.md) | Roteiro que o Claude do cliente segue para avaliar o que aproveitar |
| [`CATALOGO.md`](CATALOGO.md) | Cada peça do kit: problema que resolve, pré-requisitos, sistema, custo e risco |
| [`guias/`](guias/) | Passo a passo de instalação e uso |
| [`jev/`](jev/) | Julgamentos rápidos do TypeSafe Jev no Claude: hooks do Claude Code e conector MCP |
| [`mods/`](mods/) | Mods do Claude Code: quadro de tarefas e painel de memórias usadas |
| [`sdr/`](sdr/) | Agente SDR (pré-vendas): guia de montagem em Markdown, PDF e Word, e a skill pronta para instalar |
| [`atendimento-whatsapp/`](atendimento-whatsapp/) | Atendimento por WhatsApp com IA: guia de instalação e painel, pelo OpenWA ou pela API oficial |
| [`equipe/`](equipe/) | Kit para equipes: painel do departamento, dashboard de tarefas e base de conhecimento na rede |

## Regras do kit

- **Nenhum dado de cliente entra neste repositório.** Nada de CPF, folha, processo, nome de colaborador ou prompt real.
- **Nenhuma chave ou token.** Cada instalação usa a própria chave, guardada na máquina e nunca no Git.
- Peça nova entra primeiro em modo de teste (só registra), e só passa a agir depois de medida.
