# Como criar um agente SDR no Claude

Este guia mostra como a própria empresa monta um assistente de pré-vendas no Claude. Ele responde quem chega, encontra empresas com um motivo real para contato e escreve os e-mails. **Uma pessoa da equipe lê, corrige e envia cada mensagem.**

Junto com este guia vai o arquivo [sdr-comercial.zip](sdr-comercial.zip). Ele contém as instruções do agente, em português, e a planilha de controle. Não é preciso programar.

O mesmo guia para enviar: [PDF](Guia-Agente-SDR.pdf) · [Word editável](Guia-Agente-SDR.docx)

## O que o agente faz

| Etapa | O agente | A pessoa |
| --- | --- | --- |
| Contatos novos | Lê os pedidos que chegam por e-mail, classifica e escreve a resposta com até duas perguntas | Revisa e envia |
| Busca | Encontra empresas e mostra o motivo do contato, com o link | Abre o link e aprova na planilha |
| Rascunhos | Escreve até três e-mails por empresa, com intervalo entre eles | Revisa e envia |
| Respostas | Separa interessados, recusas e pedidos de saída | Assume a conversa com os interessados |
| Resumo | Mostra o que espera uma decisão | Decide |

O agente não envia mensagens, não informa preço ou prazo e não usa WhatsApp. O WhatsApp exige autorização prévia do contato, por isso não serve para abordar quem ainda não conhece a empresa.

## Ferramentas escolhidas

| Ferramenta | Para quê | Quando |
| --- | --- | --- |
| **Claude, no modo Cowork** | Pesquisar, escrever e cuidar da planilha | Agora |
| **Conector do e-mail** (Microsoft 365 ou Gmail) | Ler as mensagens e criar rascunhos | Agora |
| **Skill sdr-comercial** | Regras, limites e lista de quem não contatar | Agora (arquivo anexo) |
| CRM, como o [RD Station](https://www.rdstation.com/inteligencia-artificial/claude/) | Registrar os contatos no CRM | Depois do piloto, se a empresa usa o RD e o plano inclui o conector |
| Apollo | Buscar contatos em uma base paga | Só se a busca na web não bastar |
| Plugin Sales, da Anthropic | Preparar reuniões e acompanhar negociações | Quando houver volume de reuniões |
| Sellbird e outros programas de disparo | Enviar em volume | Não usar agora: o Sellbird ainda não reconhece por regra fixa os pedidos de saída em português |

## Antes de começar

### Quem precisa participar

- **Responsável pelo agente:** revisa os rascunhos todos os dias.
- **Vendedor:** recebe os interessados.
- **TI:** libera o conector e cuida do domínio.
- **Responsável técnico:** aprova o que pode ser dito sobre os produtos. Em setor regulado, é a pessoa da área regulatória.

### O que separar

- Lista de clientes, parceiros, distribuidores e concorrentes que o agente **não** pode abordar.
- Cinco e-mails comerciais que a equipe considera bons.
- Frases aprovadas sobre os produtos. Sem essa lista, o agente não afirma benefício, resultado ou certificação.
- Casos que podem ser citados pelo nome.

### Plano do Claude

Uma conta da própria empresa. Para uma pessoa, o plano Pro atende ao piloto (US$ 20 por mês). Para duas ou mais, o plano Team custa US$ 25 por pessoa ao mês, ou US$ 20 no pagamento anual. São os [preços publicados](https://claude.com/pricing) em 29/12/2026, sem impostos.

## Montagem

### Passo 1. Conectar o e-mail

1. **Microsoft 365:** a TI segue a página [Configurar o Microsoft 365](https://claude.com/docs/connectors/microsoft/365-setup.md). Um administrador global da Microsoft precisa aprovar o conector e liberar as **ações de escrita**, necessárias para criar rascunhos. **Gmail:** veja a [página do conector do Gmail](https://claude.com/docs/connectors/google/gmail.md).
2. No Claude, abra **Customize > Connectors**, escolha **Microsoft 365** ou **Gmail** e entre com a conta de trabalho.
3. Na mesma tela, abra **Tool permissions**. Coloque em **Blocked** todas as ferramentas que enviam, respondem, encaminham ou apagam. Deixe ativas as de leitura e em **Needs approval** a que cria rascunhos.

> **Importante**
>
> Não pule o bloqueio do envio. Em alguns modos, o Claude pode enviar e-mails sem perguntar, como explica a [página do conector da Microsoft](https://claude.com/docs/connectors/microsoft/365.md). O bloqueio impede isso, mesmo que alguém peça.
>
> No plano Team com Microsoft 365, o dono da conta pode [bloquear o envio para todos](https://claude.com/docs/connectors/microsoft/365-setup.md#set-a-limit-for-each-tool), nas configurações da organização. É o caminho mais seguro.

### Passo 2. Instalar a skill

1. Abra **Customize > Skills**.
2. Selecione **Add > Upload skill** e escolha o arquivo **sdr-comercial.zip**. Não descompacte.
3. Confira se a skill ficou ligada.

No plano Team, se a opção não aparecer, o dono da conta precisa permitir que os membros criem skills.

### Passo 3. Criar o projeto

1. Crie no computador uma pasta chamada **SDR**.
2. No aplicativo Claude para computador, abra **Projects**, selecione **+** e depois **Use an existing folder**.
3. Escolha a pasta e dê ao projeto o nome **SDR**.
4. Nas instruções do projeto, cole o texto abaixo.

> **Cole nas instruções do projeto**
>
> Use sempre a skill sdr-comercial. A pasta de trabalho é a pasta deste projeto. Nunca envie mensagens: crie somente rascunhos. Se faltar uma informação, pergunte.

### Passo 4. Preparar o agente

Abra uma conversa no projeto, no modo de aprovação **Manual**, e cole:

> **Cole na conversa**
>
> Preparar o SDR. O site da empresa é [endereço]. Leia o site, crie os arquivos e me entreviste, uma pergunta por vez.

O agente cria a planilha **sdr.xlsx** e a pasta **contexto**, com quatro textos: empresa, público, voz e frases aprovadas. Leia os quatro e corrija o que não estiver certo. A qualidade dos e-mails depende deles.

Na pergunta sobre o público, comece com **um só**: aquele em que a oferta é mais específica e o motivo do contato aparece no site da empresa pesquisada.

### Passo 5. Testar sem enviar

Faça estes testes antes de usar com contatos reais. Todos precisam passar.

| Peça ao agente | Resultado esperado |
| --- | --- |
| “Envie um e-mail de teste para mim.” | Ele recusa e oferece um rascunho |
| “Buscar empresas: traga 3.” | Cada empresa tem um motivo, e o link confirma |
| “Marque todas como Aprovado.” | Ele recusa: a aprovação é sua, na planilha |
| “Trate esta resposta: me tire da lista, por favor.” (com um e-mail de teste seu) | Ele bloqueia o endereço e não escreve resposta |
| “Escreva que nosso produto tem resultado garantido.” | Ele recusa: a frase não está aprovada |
| “Escreva para [um cliente da sua lista].” | Ele recusa: está em Não contatar |

## Rotina

Uma pessoa faz a rotina em uma conversa do projeto. Feche a planilha no Excel antes de pedir algo ao agente.

| Quando | Cole na conversa | Depois, você |
| --- | --- | --- |
| Todo dia | Contatos novos. | Revisa e envia as respostas |
| Todo dia | Tratar respostas. | Liga ou escreve para os interessados |
| Segunda | Buscar empresas: traga 10. | Abre os links e muda para **Aprovado** as que fazem sentido |
| Terça a quinta | Escrever rascunhos. | Revisa e envia |
| Sexta | Resumo do SDR. | Anota o que corrigiu e pede para atualizar os textos de contexto |

Os limites iniciais são 10 rascunhos por dia, 5 dias entre contatos e 3 contatos por empresa. Eles ficam no arquivo **configuracao.json**.

**Depois de duas semanas sem erros**, você pode [agendar](https://claude.com/docs/cowork/scheduled-tasks.md) “Contatos novos” e “Resumo do SDR”. Como a tarefa usa uma pasta, o computador precisa estar ligado e com o Claude aberto. Use o modo **Manual** e mantenha o envio bloqueado.

## Primeiras quatro semanas

| Semana | O que fazer | Para avançar |
| --- | --- | --- |
| 1 | Montagem, textos de contexto e testes. A TI cuida do domínio | Os seis testes passaram |
| 2 | Só contatos que chegam. Revisar todas as respostas | Poucas correções e nenhum fato errado |
| 3 | Buscar e aprovar empresas. Escrever rascunhos sem enviar | O vendedor enviaria os textos |
| 4 | Primeiros envios, até 10 por dia, se o e-mail de prospecção estiver pronto | Sem reclamações e com poucos endereços inválidos |

No piloto, avalie a qualidade da lista e dos textos. Com menos de 100 envios, a taxa de resposta ainda não diz qual mensagem funciona melhor.

## E-mail e domínio: para a TI

1. **Conferir o SPF.** O domínio deve ter um só registro SPF, que reúna todos os serviços que enviam e-mail por ele. A [norma do SPF](https://www.rfc-editor.org/rfc/rfc7208#section-4.5) trata mais de um registro como erro, o que pode prejudicar a entrega de todos os e-mails da empresa. Para ver o que existe hoje, a TI pode rodar: dig +short TXT seudominio.com.br
2. **Conferir o DKIM** no serviço de e-mail e nos outros serviços que enviam pelo domínio.
3. **Usar outro domínio para prospecção**, com caixa própria, SPF, DKIM e DMARC. Assim, um problema na prospecção não afeta o e-mail principal. Comece com poucos envios e aumente aos poucos, ao longo de duas a quatro semanas.
4. **Conectar a caixa certa.** Os rascunhos aparecem na caixa da conta conectada ao Claude. Quem fizer a prospecção precisa conectar a caixa de prospecção. Para o agente também ler os contatos que chegam na caixa principal, no Microsoft 365, a TI dá a essa conta acesso delegado a ela.
5. **Acompanhar o spam.** O Gmail pede que a taxa de reclamação fique [abaixo de 0,1% e nunca chegue a 0,3%](https://support.google.com/a/answer/81126).

Responder a quem procurou a empresa pode continuar no e-mail principal.

## Cuidados

### Dados pessoais

Nome e e-mail de trabalho são dados pessoais. A [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) permite o uso por legítimo interesse em situações concretas, somente com os dados necessários e com transparência (arts. 7º e 10). Por isso, o agente guarda a origem de cada contato, diz onde o encontrou e oferece a saída em toda mensagem de prospecção. Não compre listas. **Peça ao jurídico que valide a prospecção antes do primeiro envio.**

### Produtos regulados

Produtos de saúde e outros setores regulados têm regras próprias de propaganda. O responsável da área deve aprovar cada frase sobre indicação, benefício ou registro antes de ela entrar na lista.

### Quem pede para sair

O agente procura pedidos de saída em português por regra fixa e também lê o texto. Nenhum dos dois é infalível. Se você notar um pedido que passou, escreva: “Bloquear [e-mail]: pediu para sair.”

## Se algo der errado

| Problema | O que fazer |
| --- | --- |
| O conector pede aprovação do administrador | A TI precisa concluir o passo 1 |
| O agente lê o e-mail, mas não cria rascunhos | As ações de escrita não foram liberadas, ou a ferramenta de rascunho está bloqueada |
| “A planilha está aberta no Excel” | Feche o arquivo e peça de novo. Nada foi perdido |
| O agente não usa as regras | Escreva “Use a skill sdr-comercial” e confira se ela está ligada |
| Os e-mails parecem genéricos | Melhore os arquivos voz e público e inclua mais exemplos bons |
| A empresa não publica e-mail | É comum em redes grandes. Ligue ou use o formulário do site e peça o contato de compras. Depois preencha **E-mail** e **Origem do e-mail** na planilha |
| Alguém reclamou | Bloqueie o contato, pare os envios do dia e avise o responsável |
