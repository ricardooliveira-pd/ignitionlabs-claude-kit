import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Estado, TipoDeTarefa } from '../types'
import {
  atualizarDashboard,
  atualizarPainel,
  comecarTipo,
  conferirPasta,
  criarPainel,
  gravarFeedback,
  primeiroAcesso,
  regras,
  registrarAprendizado,
  tarefaNova,
} from './pedidos'
import { CONFIG_PADRAO, departamento, ehTipo, juntar, lerConfig, lerTipo, slugDe, windows } from './tipos'
import type { ConfigEquipe } from './tipos'

const PANE = 'painel-equipe'
const TITULO = 'Painel da equipe'
const OUTRO = '__outro__'

const vazio: Estado = {
  departamento: null,
  departamentos: Object.keys(CONFIG_PADRAO.departamentos),
  pasta: '',
  tipos: [],
  fonteTipos: 'nenhuma',
  reconhecido: '',
  escolhido: '',
  outro: '',
  feedback: '',
  aviso: '',
}

const estado = atom({ plugin: 'painel-equipe', key: 'estado' } as const, vazio)

async function config($: EngineInterface): Promise<ConfigEquipe> {
  try {
    return lerConfig(await $.fs.read(`${$.plugin.root}/config/equipe.json`))
  } catch {
    return CONFIG_PADRAO
  }
}

// Lê os tipos de tarefa da rede; se a rede não responder ao painel, usa a cópia local
// que a instalação deixa em <plugin>/tipos/<pasta do departamento>.
async function lerTipos($: EngineInterface, pastaRede: string, pastaLocal: string): Promise<{ tipos: TipoDeTarefa[]; fonte: Estado['fonteTipos'] }> {
  for (const [pasta, fonte] of [[pastaRede, 'rede'], [pastaLocal, 'local']] as const) {
    try {
      const itens = await $.fs.list(pasta)
      const tipos: TipoDeTarefa[] = []
      for (const item of itens) {
        if (item.kind !== 'file' || !ehTipo(item.name)) continue
        const arquivo = juntar(pastaRede, item.name)
        try {
          tipos.push(lerTipo(slugDe(item.name), arquivo, await $.fs.read(juntar(pasta, item.name))))
        } catch {
          // arquivo ilegível: fica de fora
        }
      }
      if (tipos.length > 0 || fonte === 'local') return { tipos: tipos.sort((a, b) => a.nome.localeCompare(b.nome)), fonte: tipos.length ? fonte : 'nenhuma' }
    } catch {
      // tenta a próxima fonte
    }
  }
  return { tipos: [], fonte: 'nenhuma' }
}

// Reconhece o tipo de tarefa pela assinatura: todos os arquivos dela existem na pasta atual.
async function reconhecer($: EngineInterface, tipos: TipoDeTarefa[]): Promise<string> {
  for (const t of tipos) {
    if (t.assinatura.length === 0) continue
    try {
      let todos = true
      for (const arq of t.assinatura) {
        if (!(await $.fs.exists(arq))) {
          todos = false
          break
        }
      }
      if (todos) return t.slug
    } catch {
      return ''
    }
  }
  return ''
}

async function carregar($: EngineInterface): Promise<void> {
  const cfg = await config($)
  const nome = (await $.store.get('departamento')) as string | undefined
  const d = nome ? departamento(cfg, nome) : null
  const pasta = await $.session.cwd()
  let tipos: TipoDeTarefa[] = []
  let fonte: Estado['fonteTipos'] = 'nenhuma'
  let reconhecido = ''
  if (d) {
    const local = `${$.plugin.root}/tipos/${cfg.departamentos[d.nome]?.pasta ?? d.nome}`
    const lido = await lerTipos($, d.tipos, local)
    tipos = lido.tipos
    fonte = lido.fonte
    reconhecido = await reconhecer($, tipos)
  }
  await update($, estado, s => ({
    ...s,
    departamento: d,
    departamentos: Object.keys(cfg.departamentos),
    pasta,
    tipos,
    fonteTipos: fonte,
    reconhecido,
    escolhido: s.escolhido && tipos.some(t => t.slug === s.escolhido) ? s.escolhido : reconhecido,
    aviso: '',
  }))
}

async function pedir($: EngineInterface, texto: string) {
  await $.prompt.submit({ text: texto, asUser: true })
}

async function escolherDepartamento($: EngineInterface, nome: string) {
  await $.store.set('departamento', nome)
  await carregar($)
  $.ui.toast(`Departamento: ${nome}`)
}

async function raiz($: EngineInterface): Promise<string> {
  return (await config($)).raiz
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'painel',
      description: 'Abre o painel da equipe. Com um pedido depois do nome, manda o pedido ao Claude com as regras do departamento.',
    })
    await carregar($)
    void $.ui.open({ id: PANE, title: TITULO })

    return next(e)
  })

  on('command.run', { command: 'painel' }, async ($, e) => {
    await carregar($)
    await $.ui.open({ id: PANE, title: TITULO })
    const pedido = String((e as { args?: string }).args ?? '').trim()
    if (pedido) {
      $.clock.after(0, () => void pedir($, pedido))
      return { text: 'Painel aberto. Pedido enviado ao Claude.' }
    }
    const s = await read($, estado)
    if (!s.departamento) return { text: 'Painel aberto. Escolha o seu departamento no painel para começar.' }
    return { text: `Painel aberto: ${s.departamento.nome}, ${s.tipos.length} tipos de tarefa. Dica: /painel <pedido> manda o pedido ao Claude.` }
  })

  // As regras do departamento entram em toda conversa, com ou sem o painel aberto.
  on('prompt.compose', async ($, e, next) => {
    const res = await next(e)
    const s = await read($, estado)
    if (!s.departamento) return res
    const texto = regras(s.departamento, await config($))

    return { ...res, sections: [...res.sections, { id: 'painel-equipe:regras', text: texto, scope: 'session' as const }] }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const els = $.ui.resolve(e)
    const { Box, Text, Button } = els
    const Select = 'Select' in els ? els.Select : null
    const Input = 'Input' in els ? els.Input : null
    const s = await read($, estado)
    const cfg = await config($)
    const r = cfg.raiz

    if (!s.departamento) {
      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>Bem-vindo ao Claude Code · {cfg.escritorio}</Text>
          <Text>Este painel ajuda você a começar cada tarefa do jeito certo, guardar o que aprendeu e avisar a equipe.</Text>
          {Select ? (
            <Select
              key="departamento"
              label="Seu departamento"
              options={s.departamentos.map(n => ({ value: n, label: n }))}
              onSelect={(v: string) => void escolherDepartamento($, v)}
            />
          ) : (
            <Box flexDirection="column">
              {s.departamentos.map(n => (
                <Button key={`dep-${n}`} label={n} onPress={() => void escolherDepartamento($, n)} />
              ))}
            </Box>
          )}
        </Box>
      )
    }

    const d = s.departamento
    const tipo = s.tipos.find(t => t.slug === s.escolhido) ?? null
    const reconhecido = s.tipos.find(t => t.slug === s.reconhecido) ?? null
    const opcoes = [...s.tipos.map(t => ({ value: t.slug, label: t.nome })), { value: OUTRO, label: 'Outro (descrever a tarefa)' }]

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          <Text bold>{d.nome}</Text>
          <Text dimColor>Pasta aberta: {windows(s.pasta)}</Text>
          {reconhecido && <Text color="green">Pasta reconhecida: {reconhecido.nome}</Text>}
        </Box>

        <Box flexDirection="column">
          <Text bold>1. Tipo de tarefa</Text>
          {s.tipos.length === 0 && <Text dimColor>Nenhum tipo de tarefa com painel ainda. Escolha "Outro" e descreva a tarefa.</Text>}
          {Select ? (
            <Select
              key="tipo"
              label="Tarefa"
              options={opcoes}
              value={s.escolhido || undefined}
              onSelect={(v: string) => void update($, estado, x => ({ ...x, escolhido: v }))}
            />
          ) : (
            <Box flexDirection="column">
              {opcoes.map(o => (
                <Button key={`tipo-${o.value}`} label={o.label} onPress={() => void update($, estado, x => ({ ...x, escolhido: o.value }))} />
              ))}
            </Box>
          )}
          {tipo && <Button key="comecar" variant="primary" label={`Começar: ${tipo.nome}`} onPress={() => void pedir($, comecarTipo(tipo, d, s.pasta))} />}
          {s.escolhido === OUTRO && Input && (
            <Input
              key="outro"
              placeholder="Descreva a tarefa: cliente, o que foi pedido, prazo"
              rows={2}
              submitLabel="começar"
              onSubmit={(v: string) => {
                if (v.trim()) void pedir($, tarefaNova(v.trim(), d, s.pasta))
              }}
            />
          )}
        </Box>

        {tipo && tipo.acoes.length > 0 && (
          <Box flexDirection="column">
            <Text bold>2. Ações prontas</Text>
            {tipo.acoes.map((a, i) => (
              <Button key={`acao-${i}`} label={a.titulo} onPress={() => void pedir($, a.texto)} />
            ))}
          </Box>
        )}

        <Box flexDirection="column">
          <Text bold>{tipo && tipo.acoes.length > 0 ? '3' : '2'}. Durante e no fim da tarefa</Text>
          <Button key="pasta" label="Estou na pasta certa?" onPress={() => void pedir($, conferirPasta(s.pasta, tipo))} />
          <Button key="aprendizado" label="Registrar um aprendizado" onPress={() => void pedir($, registrarAprendizado(d))} />
          <Button key="dashboard" label="Atualizar a tarefa no dashboard" onPress={() => void pedir($, atualizarDashboard(d, r))} />
          <Button key="criar" label="Criar o painel deste tipo de tarefa" onPress={() => void pedir($, criarPainel(d))} />
        </Box>

        <Box flexDirection="column">
          <Text bold>Feedback sobre o painel</Text>
          {Input ? (
            <Input
              key="feedback"
              placeholder="O que ajudou, o que atrapalhou, o que faltou"
              rows={2}
              submitLabel="enviar"
              onSubmit={(v: string) => {
                if (v.trim()) void pedir($, gravarFeedback(d, v.trim()))
              }}
            />
          ) : (
            <Text dimColor>Digite: /painel meu feedback sobre o painel é ...</Text>
          )}
        </Box>

        <Box flexDirection="column">
          <Button key="primeiro" label="Primeiro acesso: me guie" onPress={() => void pedir($, primeiroAcesso(d, cfg))} />
          <Button key="recarregar" label="Recarregar" onPress={() => void carregar($)} />
          <Button key="atualizar" label="Atualizar o painel" onPress={() => void pedir($, atualizarPainel(r))} />
          <Button key="trocar" label="Trocar de departamento" onPress={() => void $.store.delete('departamento').then(() => carregar($))} />
          {d.dashboard !== '' && <Text dimColor>Dashboard: {d.dashboard}</Text>}
          <Text dimColor>
            Tipos de tarefa: {s.fonteTipos === 'rede' ? windows(d.tipos) : s.fonteTipos === 'local' ? 'cópia neste computador' : 'nenhum encontrado'}
          </Text>
        </Box>
      </Box>
    )
  })
}
