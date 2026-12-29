# Atendimento por WhatsApp com IA

Este guia instala, no seu computador, um painel em que a IA responde pelo WhatsApp. A equipe acompanha as conversas, dá instruções, aprova ações e assume quando quiser.

Você escolhe como ligar o WhatsApp: pelo **OpenWA**, que não é oficial, ou pela **API oficial da Meta**.

> **É uma versão para teste.** O painel não tem senha, roda em um só computador e vem com uma empresa fictícia. Veja [Antes de atender clientes](#antes-de-atender-clientes).

## Escolha o canal

| | Opção A: OpenWA | Opção B: API oficial |
|---|---|---|
| Como conecta | QR Code, como o WhatsApp Web | Conta de desenvolvedor na Meta |
| Custo do canal | Gratuito | Cobrado pela Meta conforme o tipo de mensagem ([preços](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)) |
| Risco | O WhatsApp pode bloquear o número a qualquer momento | Sem o risco da conexão não oficial. As regras da Meta continuam valendo |
| Endereço na internet | Não precisa | Precisa de um endereço HTTPS |
| Primeira mensagem | O painel envia para telefones da lista | Só com modelo aprovado, que este painel ainda não envia |
| Indicado para | Teste e demonstração | Empresas que dependem do número |

Escolha a **Opção B** se a empresa é de saúde, finanças ou outro setor regulado, ou se vai usar o número que os clientes já conhecem.

## O que você precisa

- Um Mac. O guia não foi testado no Windows nem no Linux.
- [Node.js](https://nodejs.org) 26.
- [Claude Code](https://code.claude.com/docs) instalado e conectado à sua conta.
- **Opção A:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) e um número secundário, nunca o principal.
- **Opção B:** conta em [developers.facebook.com](https://developers.facebook.com) e um endereço HTTPS que chegue ao seu computador.

## 1. Baixe e abra o painel

No Terminal:

```bash
git clone https://github.com/ricardooliveira-pd/ignitionlabs-claude-kit.git
```

```bash
cd ignitionlabs-claude-kit/atendimento-whatsapp/painel
```

```bash
node servidor.mjs
```

Abra <http://localhost:4310>. Deixe esse Terminal aberto: se você fechar, o painel para. Use outra janela, na mesma pasta, para os próximos comandos.

## 2. Teste sem WhatsApp

Clique em **Simular conversa** e escolha **Situação do pedido**. A IA deve pedir o número do pedido e responder em alguns segundos.

Se aparecer "A IA falhou", rode `claude` no Terminal e confira se a sua conta está conectada.

Conclua este passo antes de ligar o WhatsApp.

## 3. Opção A: OpenWA

> **Leia antes.** Esta conexão contraria os termos do WhatsApp. O número pode ser bloqueado sem aviso, e a recuperação não é garantida.

1. Abra o Docker Desktop e espere ele iniciar.
2. Crie as chaves locais. Elas ficam só no seu computador:

   ```bash
   node openwa/preparar.mjs
   ```

3. Reinicie o painel: no Terminal dele, aperte **Ctrl + C** e rode `node servidor.mjs` de novo.
4. Ligue o OpenWA. Na primeira vez, ele baixa cerca de 2 GB:

   ```bash
   docker compose -f openwa/docker-compose.yml up -d
   ```

5. No painel, abra **WhatsApp**. Em **Telefones que a IA pode atender**, escreva o telefone que vai mandar as mensagens de teste e clique em **Salvar**.
6. Clique em **Mostrar QR Code**.
7. No aparelho do número secundário, abra o WhatsApp, entre em **Dispositivos conectados** e leia o código.
8. Do telefone autorizado, mande "Quanto custa o cesto?". A resposta deve trazer R$ 79,90.

Para desligar o OpenWA:

```bash
docker compose -f openwa/docker-compose.yml down
```

Para remover o número, use **Desconectar** no painel.

## 3. Opção B: API oficial da Meta

Os nomes dos menus podem mudar. Em caso de dúvida, siga o [guia da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started).

### Crie o app e pegue os dados

1. Em [developers.facebook.com](https://developers.facebook.com), crie um app com o caso de uso de WhatsApp e ligue uma conta do WhatsApp Business.
2. Em **API Setup**, a Meta oferece um número de teste. Copie o **ID do número de telefone**, que é diferente do número.
3. Nessa mesma tela, cadastre o seu telefone como destinatário de teste.
4. Copie o token temporário. Ele vence em poucas horas. Para uso contínuo, crie um [token de usuário do sistema](https://developers.facebook.com/documentation/business-messaging/whatsapp/access-tokens).
5. Nas configurações básicas do app, copie a **chave secreta do app**.

### Preencha o painel

1. Crie o arquivo de configuração:

   ```bash
   cp oficial/.env.exemplo oficial/.env
   ```

2. Abra `oficial/.env` em um editor de texto e preencha os quatro valores. `META_VERIFICAR` é uma senha longa que você inventa.
3. Confira os dados. Este comando não envia mensagem:

   ```bash
   node oficial/conferir.mjs
   ```

4. Reinicie o painel. O Terminal deve mostrar `API oficial: recebimento em http://localhost:4311/meta`.

### Ligue o recebimento de mensagens

A Meta precisa de um endereço HTTPS para entregar as mensagens. Para teste, você pode usar o [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/):

```bash
cloudflared tunnel --url http://localhost:4311
```

> **Use a porta 4311, nunca a 4310.** A 4311 só recebe mensagens da Meta. A 4310 é o painel, que não tem senha.

1. Copie o endereço `https://...trycloudflare.com` que aparece. Ele muda cada vez que você roda o comando.
2. Na configuração de webhooks do WhatsApp, no app da Meta, informe esse endereço com `/meta` no final e a senha de `META_VERIFICAR`.
3. Assine o campo **messages**.
4. No painel, em **WhatsApp**, salve o seu telefone em **Telefones que a IA pode atender**.
5. Do seu telefone, mande "Quanto custa o cesto?" para o número de teste da Meta.

### Limites da API oficial

- A IA só responde até 24 horas depois da última mensagem do cliente. Depois disso, a Meta só aceita [modelos aprovados](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview), que este painel ainda não envia.
- A Meta pode deixar de informar o telefone de quem usa [nome de usuário](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids). O painel ignora essas mensagens.
- Para usar um número próprio, é preciso [registrar o número](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/registration) na API.

## Coloque a sua empresa

1. No painel, abra **Instruções** e troque **Fatos aprovados** e **Voz da marca**. A IA só afirma o que está ali ou no resultado de uma consulta.
2. Pedidos, produtos e agenda são fictícios e ficam em `ferramentas.mjs`. Para usar os seus sistemas, peça ao Claude Code: *"Leia ferramentas.mjs e troque os dados fictícios por uma conexão com o meu sistema. Mantenha a conferência de identidade e a aprovação do cancelamento."*

## Como funciona no dia a dia

- A IA só atende os telefones da lista. O painel não grava as mensagens dos outros. Na Opção A, o OpenWA guarda uma cópia de tudo por 1 dia.
- Responda pelo painel. Na Opção A, se você responder pelo celular, a IA não fica sabendo e pode falar junto.
- A IA não abre áudios, imagens nem arquivos. Ela pede para a pessoa escrever.
- Quando a IA não sabe ou falha, a conversa aparece em **Esperam você**.

## Se algo der errado

| Problema | O que fazer |
|---|---|
| "O OpenWA está desligado" | Abra o Docker e rode de novo o comando que liga o OpenWA |
| O aparelho fica em "conectando" | Espere um minuto, remova o aparelho novo em **Dispositivos conectados** e leia o código que estiver na tela. O WhatsApp precisa ser o principal do número |
| A IA não responde | Veja se o telefone está na lista. A tela **WhatsApp** mostra quantas mensagens foram ignoradas |
| Uma opção do guia não aparece no painel | Recarregue a página com **Cmd + R** |
| A Meta não aceita o endereço | Confira o `/meta` no final, a senha de `META_VERIFICAR` e se o painel e o túnel estão ligados |
| "A Meta recusou o pedido (190)" | O token venceu. Gere outro, troque em `oficial/.env` e reinicie o painel |

## Antes de atender clientes

- **IA:** use uma chave própria da [API da Anthropic](https://platform.claude.com), na variável `ANTHROPIC_API_KEY`, em vez da sua conta pessoal do Claude.
- **Acesso:** crie login e permissões. Não abra a porta 4310 para a internet.
- **Servidor:** use uma máquina que fique sempre ligada, com cópia de segurança.
- **Dados pessoais:** defina por quanto tempo guardar as conversas e avise o cliente de que ele fala com uma IA.
- **Regras do WhatsApp:** confira se os produtos são permitidos na [política da plataforma](https://whatsappbusiness.com/policy/). Ela restringe, por exemplo, produtos médicos e adultos.
- **Risco da Opção A:** se escolher o OpenWA, registre por escrito que a empresa conhece o risco de bloqueio.

## O que já foi testado

| Parte | Situação |
|---|---|
| Painel e conversas simuladas | Testado no macOS |
| Opção A | Testada com um número real, em poucas mensagens |
| Opção B | Testada só com uma Meta falsa. **Ainda não foi usada com uma conta real da Meta** |
| Chave da API da Anthropic | Não testada. Os testes usaram a conta do Claude |

O OpenWA é um projeto de terceiros, com [código aberto e licença MIT](https://github.com/rmyndharis/OpenWA). Este guia usa a versão 0.42.1.
