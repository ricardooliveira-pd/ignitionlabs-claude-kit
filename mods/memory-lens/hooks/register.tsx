import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { NoteHit, SkillHit, View } from '../types'
import {
  addNote,
  addSkill,
  ago,
  bySource,
  chartSvg,
  defaultRoots,
  parseVaults,
  readsOf,
  textBar,
  topNotes,
  type Root,
} from './lib'

const PANE = 'memory-lens'
const TITLE = 'Memórias e skills'

const notesAtom = atom({ plugin: 'memory-lens', key: 'notes' } as const, [] as NoteHit[])
const skillsAtom = atom({ plugin: 'memory-lens', key: 'skills' } as const, [] as SkillHit[])
const viewAtom = atom({ plugin: 'memory-lens', key: 'view' } as const, 'session' as View)
const totalNotesAtom = atom({ plugin: 'memory-lens', key: 'totalNotes' } as const, [] as NoteHit[])
const totalSkillsAtom = atom({ plugin: 'memory-lens', key: 'totalSkills' } as const, [] as SkillHit[])

type Env = { home: string; roots: Root[] }
let env: Env | null = null

async function loadEnv($: any): Promise<Env> {
  if (env) return env
  const home = (await $.env.get('HOME')) ?? ''
  let roots: Root[] = []
  try {
    roots = parseVaults(await $.fs.read(`${home}/Library/Application Support/obsidian/obsidian.json`))
  } catch {
    roots = []
  }
  env = { home, roots: roots.length > 0 ? roots : defaultRoots(home) }

  return env
}

async function loadTotals($: any): Promise<void> {
  const notes = (await $.store.get('totalNotes')) as NoteHit[] | undefined
  const skills = (await $.store.get('totalSkills')) as SkillHit[] | undefined
  await update($, totalNotesAtom, () => (Array.isArray(notes) ? notes : []))
  await update($, totalSkillsAtom, () => (Array.isArray(skills) ? skills : []))
}

async function record($: any, tool: string, input: Record<string, unknown>): Promise<void> {
  const now = await $.clock.now()
  if (tool === 'Skill') {
    const name = typeof input.skill === 'string' ? input.skill : ''
    if (name === '') return
    await update($, skillsAtom, list => addSkill(list, name, now))
    await update($, totalSkillsAtom, list => addSkill(list, name, now))
    await $.store.set('totalSkills', await read($, totalSkillsAtom))

    return
  }
  const { roots, home } = await loadEnv($)
  const found = readsOf(tool, input, roots, home)
  if (found.length === 0) return
  for (const hit of found) {
    await update($, notesAtom, list => addNote(list, hit, now))
    await update($, totalNotesAtom, list => addNote(list, hit, now))
  }
  await $.store.set('totalNotes', await read($, totalNotesAtom))
}

async function summary($: any): Promise<string> {
  const notes = await read($, notesAtom)
  const skills = await read($, skillsAtom)
  const total = await read($, totalNotesAtom)
  const lines = [
    'Dados do painel memory-lens:',
    `Nesta sessão, notas lidas: ${topNotes(notes, 20).map(n => `${n.label} [${n.source}] ×${n.count}`).join('; ') || 'nenhuma'}`,
    `Skills nesta sessão: ${skills.map(s => `${s.name} ×${s.count}`).join(', ') || 'nenhuma'}`,
    `Acumulado, notas mais lidas: ${topNotes(total, 20).map(n => `${n.label} [${n.source}] ×${n.count}`).join('; ') || 'nenhuma'}`,
  ]

  return lines.join('\n')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'lente',
      description: 'Abre o painel de memórias e skills usadas (texto livre: pergunta ao Claude sobre os dados; "zerar": limpa o acumulado)',
    })
    await loadEnv($)
    await loadTotals($)
    void $.ui.open({ id: PANE, title: TITLE })

    return next(e)
  })

  on('command.run', { command: 'lente' }, async ($, e) => {
    const args = (e.args ?? '').trim()
    if (args === '') {
      await $.ui.open({ id: PANE, title: TITLE })

      return { text: 'Painel "Memórias e skills" aberto. Use /lente zerar para limpar o acumulado, ou /lente <pergunta> para perguntar ao Claude sobre os dados.' }
    }
    if (args === 'zerar') {
      await update($, totalNotesAtom, () => [])
      await update($, totalSkillsAtom, () => [])
      await $.store.set('totalNotes', [])
      await $.store.set('totalSkills', [])

      return { text: 'Acumulado de memórias e skills zerado.' }
    }
    const text = `${args}\n\n${await summary($)}`
    $.clock.after(0, () => void $.prompt.submit({ text }))

    return { text: 'Pergunta enviada ao Claude com os dados do painel.' }
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && ran.isError !== true) {
      try {
        await record($, e.tool, e as unknown as Record<string, unknown>)
      } catch {
        // observing must never break a tool call
      }
    }

    return ran
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e) as any
    const view = await read($, viewAtom)
    const notes = view === 'session' ? await read($, notesAtom) : await read($, totalNotesAtom)
    const skills = view === 'session' ? await read($, skillsAtom) : await read($, totalSkillsAtom)
    const now = await $.clock.now()
    const top = topNotes(notes, 10)
    const max = Math.max(1, ...top.map(n => n.count))
    const reads = notes.reduce((a, n) => a + n.count, 0)
    const sortedSkills = [...skills].sort((a, b) => b.count - a.count)
    const canSvg = e.surface !== 'terminal'
    const { Svg } = $.ui.resolve(e) as any
    const width = Math.max(220, Math.min(420, ((e.props as any).bodyColumns ?? 40) * 8))

    return (
      <Box flexDirection="column" gap={1}>
        <Box gap={1}>
          <Button key="v-session" label="Sessão" variant={view === 'session' ? 'primary' : 'secondary'} onPress={() => update($, viewAtom, () => 'session' as View)} />
          <Button key="v-all" label="Acumulado" variant={view === 'all' ? 'primary' : 'secondary'} onPress={() => update($, viewAtom, () => 'all' as View)} />
        </Box>

        <Text bold>Memórias e vault</Text>
        <Text dimColor>Sempre no contexto: CLAUDE.md global e MEMORY.md</Text>
        {notes.length === 0 ? (
          <Text dimColor>Nenhuma memória ou nota do vault lida {view === 'session' ? 'nesta sessão' : 'ainda'}.</Text>
        ) : (
          <Box flexDirection="column">
            <Text dimColor>
              {notes.length} notas · {reads} leituras · {bySource(notes).map(g => `${g.source} ${g.count}`).join(' · ')}
            </Text>
            {canSvg ? (
              <Svg source={chartSvg(notes, width)} alt={`Notas mais lidas: ${top.map(n => `${n.label} ${n.count}`).join(', ')}`} isInteractive />
            ) : (
              top.map(n => (
                <Text key={n.path}>
                  {textBar(n.count, max)} {n.count} {n.label} <Text dimColor>{n.source}</Text>
                </Text>
              ))
            )}
          </Box>
        )}

        <Text bold>Skills ativadas</Text>
        {sortedSkills.length === 0 ? (
          <Text dimColor>Nenhuma skill ativada {view === 'session' ? 'nesta sessão' : 'ainda'}.</Text>
        ) : (
          <Box flexDirection="column">
            {sortedSkills.slice(0, 15).map(s => (
              <Text key={s.name}>
                {s.name} <Text dimColor>×{s.count} · {view === 'session' ? `há ${ago(s.firstAt, now)}` : ''}</Text>
              </Text>
            ))}
          </Box>
        )}
      </Box>
    )
  })
}
