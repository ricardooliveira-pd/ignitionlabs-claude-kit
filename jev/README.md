# Jev no Claude

O [Jev](https://docs.typesafe.ai), da TypeSafe, dá julgamentos rápidos e com probabilidade: escolher entre opções (`choice`), responder sim ou não (`noul`) e dar nota numa escala (`score`). Aqui ele é usado para decidir **o que entra no contexto do Claude**, sem gerar texto.

| Forma | Onde roda | Guia |
|---|---|---|
| Hooks do Claude Code | Claude Code no computador | esta página |
| Conector MCP remoto | Claude no navegador, no celular e no Claude Code | [conector-mcp.md](conector-mcp.md) |
| Skill `usar-jev` | Claude Code (e qualquer Claude que leia skills) | [skill/usar-jev](skill/usar-jev/SKILL.md) |

**Comece pela skill.** As ferramentas sozinhas não ensinam a perguntar. A skill reúne o que os testes mostraram: o item vai dentro da pergunta, um critério por pergunta, exemplos nos idiomas do conteúdo, como ler a confiança, como medir em modo sombra antes de ligar e o que não funcionou. Para instalar, copie `skill/usar-jev/` para `~/.claude/skills/usar-jev/`.

## Antes de instalar

- **Chave TypeSafe:** crie em console.typesafe.ai. A API é paga por uso.
- **Python 3**, sem pacotes extras.
- **Testado em:** macOS. Windows: não testado.
- Se a API falhar ou a chave faltar, os hooks não fazem nada e a sessão segue normal.

## Instalação dos hooks

1. Copie o conteúdo de `jev/hooks/` para `~/.claude/jev/`.
2. Crie `~/.claude/jev/config.json` a partir do `config.example.json`. Ele começa em `shadow`: só registra, não muda nada nas conversas.
3. Deixe a chave disponível para os hooks. O app desktop **não** herda as variáveis do terminal, então no macOS coloque no `~/.zshenv` (o `~/.zshrc` só é lido por terminais interativos):
   ```bash
   export TYPESAFE_API_KEY=...
   ```
   A própria pessoa digita a chave. O `jev_client.py` lê a variável de ambiente e, se ela faltar, procura a linha `export TYPESAFE_API_KEY=` no `~/.zshenv` e no `~/.zshrc`.
4. Registre os hooks em `~/.claude/settings.json` (faça cópia de segurança antes e junte com os hooks que já existem):
   ```json
   {
     "hooks": {
       "PreCompact": [
         { "hooks": [{ "type": "command", "command": "python3 ~/.claude/jev/compact_hook.py pre", "timeout": 30 }] }
       ],
       "SessionStart": [
         { "matcher": "compact", "hooks": [{ "type": "command", "command": "python3 ~/.claude/jev/compact_hook.py post", "timeout": 10 }] }
       ],
       "UserPromptSubmit": [
         { "hooks": [{ "type": "command", "command": "python3 ~/.claude/jev/pending_hook.py", "timeout": 10 }] }
       ]
     }
   }
   ```
5. Os hooks valem a partir da próxima conversa.

## 1. Apoio ao /compact

Quando o Claude Code compacta uma conversa longa, o resumo automático pode perder decisões, IDs, valores e pendências.

| Momento | Arquivo | O que faz |
|---|---|---|
| Antes de compactar | `compact_hook.py pre` | O Jev marca os trechos **literais** que precisam sobreviver e grava em `~/.claude/jev/compact/<sessão>.md` |
| Depois de compactar | `compact_hook.py post` | Compara essa lista com o resumo novo e devolve ao Claude só o que o resumo não cobre, até 4.000 caracteres |
| 1ª mensagem depois | `pending_hook.py` | Se o resumo ainda não estava gravado no passo anterior, faz a comparação aqui |

O Jev não escreve nada: só escolhe trechos que já estão na conversa. Se um trecho contradiz o resumo, vale o resumo.

**Resultado medido** (uso próprio, 2026): num teste com gabarito, o resumo sozinho manteve 15 de 27 fatos, e o resumo com o complemento manteve 20 de 27. Em 9 compactações reais, o complemento ficou entre 1.400 e 4.000 caracteres.

**Como medir antes de ligar:** com `"compact": "shadow"`, tudo roda e é registrado em `~/.claude/jev/logs/compact.jsonl`, mas nada é injetado. Depois de algumas compactações, leia os complementos em `~/.claude/jev/compact/*.delta.md`. Se fizerem sentido, troque para `"compact": "live"`.

**Desligar:** volte para `"compact": "shadow"` ou remova os três hooks do `settings.json`.

## 2. Auditoria de skills

Com muitas skills instaladas, o Claude escolhe pior: descrições vagas e skills que disputam o mesmo pedido.

```bash
python3 ~/.claude/jev/skill_audit.py
```

Para cada skill, um trecho do próprio `SKILL.md` vira o "pedido" e o Jev escolhe na lista de descrições, a mesma que o Claude vê. Se a skill não escolhe a si mesma com folga, a descrição está fraca ou colide com outra. Também dá nota à clareza de cada descrição.

Gera `~/.claude/jev/skill-audit.md`. Não altera nenhuma skill. Usa o `roster.py`, que lista as skills instaladas e guarda um cache em `roster.json`.

## O que fica na máquina

`logs/`, `compact/`, `config.json`, `roster.json` e `skill-audit.md` têm trechos de conversa e configuração da pessoa. Nunca vão para o Git (o `.gitignore` deste repositório já exclui).

## O que ficou de fora do kit, e por quê

O hook que sugeria a skill e as regras do `CLAUDE.md` a cada pedido **não está aqui**. Num replay de 444 pedidos, ele acertou ~15% das skills realmente usadas, mesmo depois de várias calibrações. A sugestão em turnos de continuação virava ruído, e cada regra precisou de um limiar próprio. Ele também depende das regras de quem o calibrou. Detalhes na seção 6 da [skill](skill/usar-jev/SKILL.md).
