---
name: usar-jev
description: Como usar o TypeSafe Jev (Choice, Noul, Score) com bons resultados, a partir de testes medidos. Usar antes de montar qualquer pergunta ao Jev (conector MCP jev_choice/jev_noul/jev_score, API systemone ou hooks), ao decidir se um problema é caso para o Jev, ao calibrar limiares ou ligar uma automação com o Jev. Não usar para gerar texto, resumir ou decidir direção criativa sem critério explícito.
---

# Usar o Jev bem

O Jev **julga, não escreve**. Ele escolhe entre opções (Choice), dá a probabilidade de sim (Noul) ou dá nota numa escala ordenada (Score), sempre com confiança. O melhor uso é decidir **o que entra no contexto** ou **o que passa adiante**: selecionar, filtrar, ordenar ou rotear, e não gerar.

Tudo abaixo veio de testes reais com números. Onde algo não foi medido, está dito.

## 1. É caso para o Jev?

**Use para:** ranking e triagem de muitos itens, roteamento, extração com conjunto fechado, verificação com limiar de confiança, etiquetagem de imagens e escolha de trechos que precisam sobreviver.

**Não use para:**
- gerar texto, resumo ou plano;
- decidir direção de design sem critério escrito;
- buscar em poucos itens quando um `grep` resolve. Num vault de 197 notas, o Jev acertou o mesmo que o `grep` (top 3 em 10 de 10 consultas). Só encurtou turnos e custo, e o ganho em base maior **não foi medido**.

## 2. Escolha o primitivo

| Pergunta | Primitivo | Atenção |
|---|---|---|
| Qual destas opções? | **Choice** | Opções que não se sobrepõem, cada uma com descrição |
| Isto é verdade? | **Noul** | Uma condição por pergunta |
| Quanto, numa escala? | **Score** | Níveis descritivos, do menor para o maior. O resultado vem **começando em 0** (some 1 para exibir de 1 a 5) |

## 3. Monte a pergunta

**3.1 O item vai dentro da pergunta, não por índice no `state`.** Este é o erro que mais custou:
- Busca em 197 notas, com o item referenciado como `notas[i]` no state: alvo no top 3 em **2 de 10**. Com o cartão da nota embutido na pergunta: **10 de 10**.
- Seleção de trechos no /compact: com o trecho embutido, passaram a sobreviver os pedidos do usuário e um alerta de problema que antes caíam.
- No conector MCP: uma chamada por item, com o item em `instructions` (ou no início do `state`) e o contexto comum no `state`.

**Duas formas de pôr o item na pergunta.** Escolha pela necessidade, não por hábito:

| Forma | Quando | Custo |
|---|---|---|
| **Um Choice** com as candidatas como opções (texto de cada uma na descrição da opção) | Escolher ou ordenar as melhores entre até algumas dezenas de candidatas | 1 pergunta |
| **Um Noul por item**, com o item dentro da pergunta | Quando cada item precisa de uma nota própria: filtrar por limiar, guardar ou descartar, ou itens que não competem entre si | 1 pergunta por item |

Num teste de busca (250 notas, 10 consultas com gabarito), as duas formas acertaram parecido. O Choice custou de 2 a 5 vezes menos tokens.

**3.1.1 Filtro local antes do Jev.** Com muitos itens, um filtro barato no código (busca por palavras, metadados, regras) reduz a lista a umas 15–30 candidatas, e o Jev julga só essas. No mesmo teste, o filtro sozinho acertou de 7 a 9 das 10 consultas, e o Jev somou de 1 a 2 acertos por cima. Cuidados:
- Se a candidata certa não passa pelo filtro, o Jev nunca a vê. Confira a cobertura do filtro com casos reais.
- Não calibre o filtro (sinônimos, pesos) olhando as mesmas consultas que vão medir o resultado: o número sai otimista.
- Se a API falhar, devolva o resultado do filtro.

**3.2 Um critério por pergunta.** Um Noul só com vários critérios ("é decisão, ID, valor ou pendência, e não é narração?") guardou narração do tipo "vou tirar um screenshot". Separar em dois Nouls (é essencial? / é só narração passageira?) resolveu: 5 de 18 trechos guardados, todos úteis.

**3.3 Exemplos nos critérios, nos idiomas do conteúdo.** Com exemplos só em português, narração em inglês escapava. Com exemplos verdadeiro/falso nas duas línguas e a frase "avalie o conteúdo, não o idioma", a narração zerou (32 → 22 trechos guardados).

**3.4 Descrições de opção no formato "o que é + quando + quando não (→ use X)".** Numa auditoria de skills, reescrever as 6 piores descrições assim levou a nota de clareza de 0,6–1,4 para 3,0 (de 3).

**3.5 Pedaços com sentido.** Quebre texto longo em parágrafos, itens de lista e tabelas, nunca num corte cego de N caracteres: o corte cego perdia os números e caminhos do fim. Tabela sozinha perde o sentido (uma tabela de descontos teve nota 0,07), então mande junto com o parágrafo que a apresenta.

**3.6 Escala descritiva no Score.** Níveis como "bloco de videogame → … → foto real" separaram foto real de render 3D com clareza. Já um Noul sobre atributo estrutural ("tem sombras entre os prédios?") respondeu sim até onde não havia: valide esse tipo de pergunta antes de confiar.

## 4. Leia a resposta

- **A confiança é calibrada:** os 2 erros em 21 imagens vieram com confiança 0,43 e 0,57. Use um limiar: acima dele o código decide sozinho, abaixo uma pessoa ou o Claude decide (`gated: escalate` no conector).
- **As escalas não são iguais.** No Choice, a confiança depende do número de opções (0,75 exige probabilidade 0,875 com 2 opções e 0,775 com 10). No Noul, a confiança é `max(p, 1-p)`. O Score usa outra fórmula.
- **Padrões do conector:** 0,75 para Choice e Noul, 0,65 para Score. São do plugin público de origem e vêm de uma amostra pequena: valide com casos do cliente.
- **Ruído:** a mesma cena capturada várias vezes variou ±0,1 no Score. Compare médias de 3 ou mais medidas, e trate diferenças menores que isso como ruído.

## 5. Meça antes de ligar

Toda automação com o Jev começa em **modo sombra**: roda, registra o que faria e não muda nada.

1. Registre em log o que seria feito (sugestão, nota, trecho escolhido).
2. Monte um **gabarito** com casos reais e conhecidos. O teste "a própria skill escolhe a si mesma" deu ~1,0 em tudo e não serviu para nada: use pedidos reais.
3. Faça **replay** do log com cada mudança de limiar ou formulação e compare acertos, ruído e perdas.
4. Só ligue o que provou valor, e ligue cada parte separadamente.
5. **Acertar não é entregar melhor.** Se possível, meça tempo ou retrabalho por tarefa, antes e depois.

## 6. O que não funcionou (não repita)

- **Sugerir a skill do pedido em todo prompt:** depois de várias calibrações, acertou ~15% das skills realmente usadas num replay de 444 prompts. Os problemas:
  - em turnos de continuação a sugestão vira ruído, porque o hook não sabe o que já está ativo;
  - ele sugeria a sub-skill no lugar da orquestradora que a coordena;
  - um corte de `fits` em 0,30 deixava passar lixo (0,31–0,33); 0,40 cortou o ruído, mas também alguns acertos.
- **Regras do CLAUDE.md por Noul:** cada regra precisou de limiar próprio. Uma disparava em ajuste visual sem movimento e teve de subir para 0,85; outra, sobre escrita em site, sub-disparava (5 de 76) e passou a considerar também o tipo do projeto.
- **Sinais de "voz" no prompt ditado:** "autocorreção" quase nunca disparou (8 de 303) e foi descartado; "múltiplos pedidos" e "decisão aberta" disparavam demais.
- **Complemento de /compact sem teto:** reinjetava 8–37 mil caracteres. Com teto de 4.000 e comparação contra o resumo novo, ficou em 1.400–4.000.

**O que funcionou:** o apoio ao /compact. Num teste com gabarito, o resumo nativo sozinho manteve 15 de 27 fatos; com o complemento escolhido pelo Jev, 20 de 27.

## 7. Custo, versão e falha

- **Tokens de entrada altos:** o critério se repete em cada pergunta. Foram 7,5–10 mil tokens para 32 perguntas, ~10 mil por pedido no sugestor de skills e ~760 mil numa auditoria completa de skills (não repita com frequência).
- **Latência:** 0,4–0,9 s por requisição com várias perguntas em paralelo.
- **Fixe a versão do modelo** (ex.: `jev-1.14.0`), nunca `jev-latest`, que muda sozinho. Para trocar, compare as duas versões no mesmo replay.
- **Falha = silêncio.** Se a API cair ou a chave faltar, a automação não faz nada e o trabalho segue. Nunca trave a sessão esperando o Jev.

## 8. Imagens (experimental)

- Exige o cabeçalho `TypeSafe-Danger-Zone-Images: true`, e a detecção de caixa (Box) exige o modelo de preview.
- **Etiquetar funciona:** 19 de 21 certas; uma pasta de 80 imagens custou US$ 0,006.
- **Box só com confiança ≥ 0,6** (nessa faixa, 9 de 9 boas numa amostra pequena), com **um alvo por pergunta**. Falha em screenshot e logo.
- **O preparo pesa mais que o modelo:** PNG transparente achatado em branco faz logo branco sumir; imagem muito larga deve ganhar margem em vez de ser ampliada; lado máximo de 1568 px; SVG não é aceito.

## 9. Dados

- Mande só o necessário. Mascare nomes de clientes (`[cliente]`) e nunca envie dado pessoal de terceiros.
- O modo automático de permissões do Claude Code pode bloquear o envio de conteúdo de cliente para uma API externa. Libere com uma regra estreita, para aquele script, e não de forma ampla.

## Fontes

Documentação e cookbooks: https://docs.typesafe.ai (comece por `llms.txt`). Leia a documentação ao vivo antes de usar recurso novo: os números acima são de testes próprios, de 2026, e podem mudar com versões novas do modelo.
