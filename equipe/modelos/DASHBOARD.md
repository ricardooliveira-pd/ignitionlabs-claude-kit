# Publicar o dashboard de tarefas do departamento

Guia para o Claude Code seguir uma vez por departamento, no computador de quem vai ser **dono** do dashboard
(a pessoa que acompanha o departamento ou um dos sócios). Os outros colaboradores não fazem este passo:
eles recebem o link.

O dashboard é uma página do Claude, compartilhada com a equipe. Todos veem a mesma lista de tarefas e podem
mudar a situação de cada uma. As tarefas ficam guardadas no próprio dashboard.

## Publicar

1. Confirme com a pessoa de qual departamento é o dashboard. O arquivo fica em
   `{{RAIZ}}\_plugin\dashboards\dashboard-<departamento>.html`.
2. Copie o arquivo para a pasta temporária (scratchpad) desta sessão, ou para a pasta em que o Claude Code está aberto.
   O Artifact só publica arquivos dessas pastas.
3. Carregue a skill `artifact-capabilities` e leia o arquivo inteiro antes de publicar.
4. Publique com o Artifact (ação `publish`) usando:
   - `capabilities`: `{"db": {}, "user": {"scopes": ["profile"]}, "sample": {}}`
   - `icon`: `checklist`
   - `description`: `Tarefas do departamento <Departamento> de {{ESCRITORIO}}: o que chegou, quem está fazendo, prazos e o que falta.`
5. Mostre o link à pessoa. Não grave nenhuma tarefa de exemplo: a equipe cadastra as tarefas reais.

## Compartilhar

6. Explique à pessoa, com estas palavras:
   "Abra o link, clique em Compartilhar e adicione cada pessoa do departamento e os sócios.
   Dê a permissão que deixa editar o conteúdo, e não só ver. Quem só pode ver não consegue mudar a situação das tarefas."

## Ligar o dashboard ao painel

7. Abra `{{RAIZ}}\_plugin\painel-equipe\config\equipe.json` e preencha o campo `dashboard` do departamento com o link.
   Mostre a mudança antes de gravar. Exemplo:

   ```json
   "{{DEPARTAMENTO_EXEMPLO}}": { "pasta": "{{DEPARTAMENTO_EXEMPLO}}", "dashboard": "https://claude.ai/artifact/..." }
   ```

8. Peça a cada colaborador para clicar em "Atualizar o painel" no painel da equipe e abrir uma conversa nova depois.

## Como o Claude atualiza o dashboard

Pelo painel, o botão "Atualizar a tarefa no dashboard" pede ao Claude que use a ferramenta `ArtifactData`
no link acima. As coleções são:

- `tarefas`: um documento por tarefa, com os campos `titulo`, `cliente`, `solicitante`, `origem` (`email`,
  `interno` ou `rotina`), `status` (`nao`, `andamento`, `envio`, `bloqueada` ou `concluida`), `prazo`
  (`AAAA-MM-DD`), `mes` (`AAAA-MM`), `resp` (id da pessoa responsável, ou vazio), `bloqueio` (motivo),
  `detalhes`, `frequencia`, `hist` (lista de `{em, por, txt}`, no máximo 30) e `atualizadaEm`.
- `rotinas`: tarefas que se repetem, com os campos `titulo`, `cliente`, `frequencia` (`mensal`, `trimestral`,
  `semestral` ou `anual`), `dia` (dia do prazo), `inicio` (`AAAA-MM`), `resp`, `detalhes` e `pausada`.

Regras: use `update` só nos campos que mudam, acrescente uma linha em `hist` dizendo o que mudou (com `por` igual a `"Claude"`), mostre a mudança
antes de gravar e nunca grave dado pessoal de funcionários dos clientes.
