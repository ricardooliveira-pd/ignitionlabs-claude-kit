# CLAUDE.md, memória e skills: o que vai em cada lugar

Cada camada de contexto custa tokens e atenção do Claude. A regra geral: **o que vale sempre vai no `CLAUDE.md`, o que vale às vezes vai numa skill, e o que o Claude aprendeu vai na memória.**

## As camadas no Claude Code

| Camada | Arquivo | Quando o Claude lê | Use para |
|---|---|---|---|
| Instruções globais | `~/.claude/CLAUDE.md` | em toda conversa, em qualquer pasta | como você trabalha: idioma, tom, o que confirmar antes de agir, o que nunca fazer |
| Instruções do projeto | `CLAUDE.md` na pasta do projeto | em toda conversa aberta nessa pasta | regras do projeto: estrutura, comandos, dados que não podem sair dali |
| Memória automática | `~/.claude/projects/<pasta>/memory/` com o índice `MEMORY.md` | o índice em toda conversa daquela pasta, e cada nota quando for pertinente | o que o Claude aprendeu com você: correções, decisões, contexto que não está no código |
| Skills | `~/.claude/skills/<nome>/SKILL.md` | só a descrição em toda conversa, e o resto quando o pedido combina | procedimentos longos que valem para um tipo de tarefa |

## CLAUDE.md que o Claude obedece

- **Instrução explícita, no imperativo.** "Antes de editar uma página publicada, mostre o plano e espere o OK" funciona melhor que "ter cuidado com o site".
- **Diga o porquê** quando a regra não é óbvia. Com o motivo, o Claude aplica a regra a casos que ela não previu.
- **Regra de dados no topo**, se houver: o que nunca sai da pasta e o que nunca vai para fora.
- **Precedência:** se a sua instrução explícita tem que vencer os padrões do Claude, escreva isso.
- **Curto.** O global é carregado em toda conversa, então cada linha custa contexto sempre. Bloco que só vale para um tipo de trabalho (um cliente, uma ferramenta) vira skill ou vai para o `CLAUDE.md` do projeto.

## Memória que ajuda

- **Uma nota, um fato**, com o tipo (perfil, correção, projeto ou referência) e, para correções, o **porquê** e **como aplicar**.
- **O índice é curto:** uma linha por nota. O conteúdo fica na nota, nunca no índice.
- **Datas absolutas** ("em 2026-12-18"), nunca "ontem" ou "semana que vem".
- **Não guarde o que o projeto já registra** (código, histórico do Git), nem segredos.
- **Promova o que se repete.** Uma correção que aparece em vários projetos deixa de ser memória de um projeto e vira regra no `CLAUDE.md` global.
- **Pode periodicamente.** A memória cresce a cada sessão. Junte notas que se sobrepõem e apague as que ficaram erradas.

## Skills sem disputa

- A **descrição** é o que o Claude vê para decidir se usa a skill. Diga em que pedidos ela se aplica e em quais **não** se aplica (e qual usar no lugar).
- Muitas skills parecidas competem entre si, e o Claude escolhe pior. Antes de instalar um pacote de terceiros, veja se ele não duplica o que você já tem.
- Para achar descrições fracas e colisões, rode a [auditoria de skills do Jev](../jev/README.md#2-auditoria-de-skills).

## Meça antes de confiar

- Para automação nova (hook, regra que injeta contexto), comece em **modo de teste**: só registre o que ela faria e leia os registros antes de ligar.
- Acertar a skill ou a regra certa não é o mesmo que entregar melhor. Se possível, compare tempo ou retrabalho por tarefa, antes e depois.
