# Instalar o painel da equipe neste computador

Guia para o Claude Code seguir, a pedido do colaborador. Escrito para Windows.
O colaborador acompanha e aprova cada passo. Fale com ele em português simples, uma etapa por vez.

O que será instalado: o **painel da equipe**, um painel que abre ao lado da conversa do Claude Code.
Ele ajuda a começar cada tarefa, guardar aprendizados, mandar feedback e atualizar o dashboard de tarefas.

## Antes de começar

1. Confira que existe a pasta `{{RAIZ}}\_plugin\painel-equipe`, com o arquivo `.claude-plugin\plugin.json` dentro.
   - Se a pasta `{{RAIZ}}` não estiver acessível, pare e diga ao colaborador para chamar {{SUPORTE}}. Não tente mapear a rede nem peça senha.
2. Descubra a pasta do usuário (`$env:USERPROFILE` no PowerShell, ou `%USERPROFILE%`). Exemplo: `C:\Users\maria`.
   Neste guia ela aparece como `<USUARIO>`.

## Instalar

3. Copie a pasta inteira `{{RAIZ}}\_plugin\painel-equipe` para `<USUARIO>\.claude\mods\painel-equipe`.
   Se já existir, substitua pelo conteúdo novo. No PowerShell:

   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\mods" | Out-Null
   if (Test-Path "$env:USERPROFILE\.claude\mods\painel-equipe") { Remove-Item -Recurse -Force "$env:USERPROFILE\.claude\mods\painel-equipe" }
   Copy-Item -Recurse -Force "{{RAIZ}}\_plugin\painel-equipe" "$env:USERPROFILE\.claude\mods\painel-equipe"
   ```

4. Copie a cópia local dos tipos de tarefa (o painel usa se a rede não responder). Para cada departamento que existir em
   `{{RAIZ}}` (por exemplo `{{DEPARTAMENTO_EXEMPLO}}`), copie `{{RAIZ}}\<Departamento>\tipos-de-tarefa\*.md` para
   `<USUARIO>\.claude\mods\painel-equipe\tipos\<Departamento>\`. Se a pasta de tipos estiver vazia, pule este passo.

   ```powershell
   $dep = "{{DEPARTAMENTO_EXEMPLO}}"
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\mods\painel-equipe\tipos\$dep" | Out-Null
   Copy-Item -Force "{{RAIZ}}\$dep\tipos-de-tarefa\*.md" "$env:USERPROFILE\.claude\mods\painel-equipe\tipos\$dep\" -ErrorAction SilentlyContinue
   ```

5. Ative o painel no arquivo `<USUARIO>\.claude\settings.json`.
   - Antes de mudar, faça uma cópia de segurança: `settings.json.bak-AAAA-MM-DD`.
   - Se o arquivo não existir, crie com o conteúdo abaixo.
   - Se existir, mantenha todo o resto como está e só acrescente, dentro de `"env"`, a chave
     `CLAUDE_CODE_PLUGIN_DIRS` apontando para a pasta do painel. Se a chave já existir com outro valor,
     acrescente o caminho novo no fim, separado por `;`.
   - Mostre ao colaborador o arquivo antes e depois, e só grave depois que ele confirmar.

   ```json
   {
     "env": {
       "CLAUDE_CODE_PLUGIN_DIRS": "C:\\Users\\<nome>\\.claude\\mods\\painel-equipe"
     }
   }
   ```

   O valor é a pasta do próprio painel (a que tem `.claude-plugin\plugin.json`), não a pasta `mods`.
   Em JSON, cada `\` do caminho vira `\\`.

6. Se o Claude Code avisar que precisa do Git (Git for Windows), instale com
   `winget install --id Git.Git -e`. Se pedir senha de administrador, pare e diga ao colaborador para chamar {{SUPORTE}}.

## Conferir

7. Diga ao colaborador, com estas palavras:
   "Pronto. Agora feche esta conversa e abra uma conversa nova no Claude Code, na pasta de uma tarefa sua na rede.
   O painel da equipe deve abrir ao lado. Se não abrir, digite `/painel` e aperte Enter.
   Na primeira vez, escolha o seu departamento no painel e clique em 'Primeiro acesso: me guie'."
8. O painel só funciona a partir de uma conversa nova. Nesta conversa ele não aparece.

## Atualizar

Quando houver versão nova do painel ou tipos de tarefa novos na rede, o colaborador clica em "Atualizar o painel".
Nesse caso, refaça só os passos 3 e 4. O `settings.json` não muda. No fim, diga ao colaborador que o painel novo vale
a partir da próxima conversa.

## Se algo der errado

- **O painel não abre na conversa nova:** confira o caminho em `CLAUDE_CODE_PLUGIN_DIRS` (passo 5), se a pasta tem
  `.claude-plugin\plugin.json` e se o Claude está atualizado. Digite `/painel` para abrir.
- **O `/painel` não aparece na lista ao digitar `/`:** é normal. Digite o comando completo e aperte Enter.
- **O painel abre, mas não mostra os tipos de tarefa:** refaça o passo 4 e clique em "Recarregar".
- Anote o que aconteceu num arquivo em `{{RAIZ}}\<Departamento>\feedback\`, para quem revisa ver.
