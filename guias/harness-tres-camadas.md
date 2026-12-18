# Harness em três camadas

Como organizar o que o Claude usa numa equipe, para que ele siga o mesmo procedimento em todas as máquinas, aprenda com o uso e nunca misture dados pessoais com conhecimento.

## As camadas

| Camada | Contém | Onde fica | Quem edita |
|---|---|---|---|
| **Procedimentos** | skills, comandos, `CLAUDE.md` do departamento | plugin do Claude Code, na rede ou num repositório | quem revisa (o consultor ou um responsável interno) |
| **Conhecimento** | regras de cada cliente, tolerâncias, decisões, tipos de tarefa | pasta de conhecimento do departamento, em Markdown | a equipe propõe, quem revisa aprova |
| **Dados** | planilhas, documentos, CPFs, processos | pastas de trabalho, onde já estão | quem executa a tarefa |

## Princípios

- **Aditivo.** O harness vive numa pasta própria (ex.: `CLAUDE\`). As pastas de trabalho não são reorganizadas. Padronizá-las é um projeto à parte, com aprovação dos sócios e plano de migração.
- **A unidade é a tarefa, não a pasta.** O estado das tarefas fica num dashboard, e o conhecimento fica na pasta.
- **Ninguém edita skill direto.** O caminho é: a pessoa registra um aprendizado, ele cai numa pasta de entrada, quem revisa aprova e só então ele entra no procedimento.
- **Revisão semanal:** correções que se repetem, etapas ainda manuais e onde o Claude errou, sempre sem dados pessoais.
- **Um departamento não lê a pasta do outro.**
- **Markdown em pasta:** o Claude lê direto, sem formato preso a uma ferramenta. O Obsidian entra só para visualizar.

## Dados pessoais (LGPD)

- Dado pessoal de terceiros (CPF, salário, folha, afastamento, processo, parte) fica nas pastas de trabalho. Nunca vai para dashboard, aprendizado, plugin, skill ou base de conhecimento.
- O dashboard compartilhado mostra só dados da tarefa (cliente, título, responsável, prazo, situação) e, no máximo, um identificador e totais.
- Escreva a regra no `CLAUDE.md` de cada departamento. O Claude segue o que está escrito.
- Controle de jornada de colaborador é dado pessoal e tema trabalhista: é uma etapa própria, com termo de ciência.
- Advocacia: o sigilo profissional se soma à LGPD.

## Validar uma skill antes de entregar

1. Escolha 2 ou 3 casos que a equipe já fez como gabarito.
2. Defina o critério de aceite antes de rodar. Só entram na skill as verificações **exatas**, que dá para refazer à mão.
3. Rode, compare e classifique cada diferença: erro do Claude, erro no trabalho original ou **regra que não estava escrita**. Esta última é a mais valiosa, porque vira conhecimento documentado.
4. Revise as diferenças com quem fez o trabalho original.
5. A skill só vira oficial depois que um caso novo passar sem ajuste.

Regras que nasceram de erro:

- Toda verificação nova começa com falsos positivos. Explique cada achado antes de reportar. Se não dá para explicar, a regra não está pronta.
- Nenhum valor de tabela (alíquota, piso, encargo) é preenchido de memória. Ele nasce como "não confirmado", e a verificação que depende dele não roda.
- Um falso positivo entregue ao profissional custa mais que um achado perdido, porque queima a confiança na ferramenta inteira.

## Arquivos: servidor local ou nuvem

Não há resposta única: depende da internet e da TI do cliente. Uma opção a avaliar em cada diagnóstico é o modelo híbrido: arquivos na nuvem, sincronizados e com cópia local em cada máquina. O Claude lê a pasta local e o trabalho continua se a internet cair.

- Marque as pastas de trabalho para ficar **sempre no computador**. Arquivos só "sob demanda" podem falhar na leitura.
- Dois usuários editando o mesmo arquivo geram conflito de sincronização.
- Migrar os arquivos é recomendação, não execução: quem executa é a TI do cliente.

Para montar este harness numa equipe, veja o [kit de equipe](../equipe/README.md).
