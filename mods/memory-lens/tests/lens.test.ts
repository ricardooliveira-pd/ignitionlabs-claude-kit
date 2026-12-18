import { describe, expect, mock, test } from 'claude-code/testing'

import { chartSvg, defaultRoots, pathsInCommand, readsOf } from '../hooks/lib'

const HOME = '/Users/x'
const roots = defaultRoots(HOME)
const MEM = `${HOME}/.claude/projects/-Users-x/memory/core_profile.md`
const NOTE = `${HOME}/Documents/Obsidian Vault/Patterns/Hero Section.md`

describe('lib', () => {
  test('classifies Read of a memory file and a vault note', async () => {
    expect(readsOf('Read', { file_path: MEM }, roots, HOME)[0]?.source).toBe('Memória')
    expect(readsOf('Read', { file_path: NOTE }, roots, HOME)[0]?.label).toBe('Patterns/Hero Section')
    expect(readsOf('Read', { file_path: `${HOME}/Git/a.md` }, roots, HOME)).toHaveLength(0)
  })

  test('finds paths in shell reads, escaped spaces and ~ included', async () => {
    const cmd = `cat ~/.claude/projects/-Users-x/memory/active_projects.md; head -20 ~/Documents/Obsidian\\ Vault/Patterns/Hero\\ Section.md`
    const found = pathsInCommand(cmd, roots, HOME)
    expect(found).toContain(`${HOME}/.claude/projects/-Users-x/memory/active_projects.md`)
    expect(found).toContain(NOTE)
    expect(pathsInCommand(`ls ${HOME}/Documents/Obsidian\\ Vault/Patterns/a.md`, roots, HOME)).toHaveLength(0)
  })

  test('chart is one svg with a bar per note', async () => {
    const svg = chartSvg([{ path: NOTE, label: 'Patterns/Hero <x>', source: 'Obsidian Vault', count: 2, lastAt: 1 }])
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('Hero &lt;x&gt;')
  })
})

test('a read and a skill show up in the pane on desktop', async ($, on) => {
  mock.clock(on)
  mock.env(on, { HOME })
  mock.store(on)
  on('tool.call', () => ({ result: 'ok', text: 'ok' }) as never)
  await $.tool.call({ tool: 'Read', file_path: MEM } as never)
  await $.tool.call({ tool: 'Skill', skill: 'impeccable' } as never)
  const ui = await $.ui.mount({
    plugin: 'memory-lens',
    surface: 'desktop',
    component: 'Pane',
    requestId: 'memory-lens',
    props: { title: 'Memórias e skills', isFocused: false, bodyColumns: 48, placement: 'dock' },
  } as never)
  expect(await ui.find({ type: 'Svg' } as never)).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /impeccable/ } as never)).toBeDefined()
})
