import type { NoteHit, SkillHit } from '../types'

export type Root = { path: string; source: string }
export type Found = { path: string; label: string; source: string }

export const MEMORY_SOURCE = 'Memória'

const SHORT_NAMES: Record<string, string> = {}

const PALETTE = ['#4f7cff', '#e0803a', '#2fa88a', '#b05bd6', '#d4a72c', '#d1546a', '#5aa0c8']

export function defaultRoots(home: string): Root[] {
  return [
    'Documents/Obsidian Vault',
    'Documents/Obsidian',
  ].map(rel => rootOf(`${home}/${rel}`))
}

function rootOf(path: string): Root {
  const name = path.split('/').filter(Boolean).pop() ?? path

  return { path, source: SHORT_NAMES[name] ?? name }
}

/** Reads the vault list out of Obsidian's own obsidian.json. */
export function parseVaults(text: string): Root[] {
  try {
    const data = JSON.parse(text) as { vaults?: Record<string, { path?: string }> }

    return Object.values(data.vaults ?? {})
      .map(v => v.path)
      .filter((p): p is string => typeof p === 'string' && p.length > 0)
      .map(rootOf)
  } catch {
    return []
  }
}

const MEMORY_RE = /\/\.claude\/projects\/[^/\s'"]+\/memory\/([^/\s'"]+?\.md)/

export function classify(path: string, roots: Root[]): Found | null {
  const memory = MEMORY_RE.exec(path)
  if (memory) {
    return { path, label: (memory[1] ?? '').replace(/\.md$/, ''), source: MEMORY_SOURCE }
  }
  for (const root of roots) {
    if (path.startsWith(`${root.path}/`) && path.endsWith('.md')) {
      const rel = path.slice(root.path.length + 1).replace(/\.md$/, '')
      const parts = rel.split('/')

      return { path, label: parts.slice(-2).join('/'), source: root.source }
    }
  }

  return null
}

const READING_COMMAND = /(^|[\s;|&(])(cat|head|tail|sed|less|bat|nl|awk)\s/

/** Paths a shell command reads, among memory files and vault notes. */
export function pathsInCommand(command: string, roots: Root[], home: string): string[] {
  if (!READING_COMMAND.test(command)) {
    return []
  }
  const cmd = command
    .replace(/\\ /g, ' ')
    .replace(/(^|[\s'"=])~\//g, `$1${home}/`)
    .replace(/\$HOME\//g, `${home}/`)
    .replace(/\$\{HOME\}\//g, `${home}/`)
  const found = new Set<string>()

  for (const m of cmd.matchAll(new RegExp(`\\S*${MEMORY_RE.source}`, 'g'))) {
    found.add(m[0].replace(/^['"]/, ''))
  }
  for (const root of roots) {
    let from = 0
    for (;;) {
      const at = cmd.indexOf(`${root.path}/`, from)
      if (at < 0) {
        break
      }
      from = at + 1
      let rest = cmd.slice(at)
      const stop = rest.search(/['"\n;|]|\s>|\s2>|&&/)
      rest = stop < 0 ? rest : rest.slice(0, stop)
      const md = rest.indexOf('.md')
      if (md < 0 || rest.includes('*')) {
        continue
      }
      found.add(rest.slice(0, md + 3))
    }
  }

  return [...found]
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined
}

/** What one tool call read, among memory files and vault notes. */
export function readsOf(
  tool: string,
  input: Record<string, unknown>,
  roots: Root[],
  home: string,
): Found[] {
  const paths: string[] = []

  if (tool === 'Read') {
    const p = str(input.file_path)
    if (p) paths.push(p)
  } else if (tool === 'Bash') {
    const c = str(input.command)
    if (c) paths.push(...pathsInCommand(c, roots, home))
  } else if (tool === 'mcp__obsidian__read-note') {
    const vault = str(input.vault) ?? 'Obsidian'
    const file = str(input.filename)
    if (!file) return []
    const folder = str(input.folder)
    const rel = (folder ? `${folder}/${file}` : file).replace(/\.md$/, '')
    const root = roots.find(r => r.path.split('/').pop() === vault)

    return [
      {
        path: `obsidian:${vault}/${rel}`,
        label: rel.split('/').slice(-2).join('/'),
        source: root?.source ?? SHORT_NAMES[vault] ?? vault,
      },
    ]
  } else if (/^mcp__(filesystem|[\w-]*obsidian[\w-]*)__read_/.test(tool)) {
    const p = str(input.path)
    if (p) paths.push(p)
    if (Array.isArray(input.paths)) {
      paths.push(...input.paths.filter((x): x is string => typeof x === 'string'))
    }
  }

  return paths.map(p => classify(p, roots)).filter((f): f is Found => f !== null)
}

export function addNote(list: NoteHit[], hit: Found, now: number): NoteHit[] {
  const old = list.find(n => n.path === hit.path)
  if (old) {
    return list.map(n => (n === old ? { ...n, count: n.count + 1, lastAt: now } : n))
  }

  return [...list, { ...hit, count: 1, lastAt: now }].slice(-500)
}

export function addSkill(list: SkillHit[], name: string, now: number): SkillHit[] {
  const old = list.find(s => s.name === name)
  if (old) {
    return list.map(s => (s === old ? { ...s, count: s.count + 1 } : s))
  }

  return [...list, { name, count: 1, firstAt: now }].slice(-200)
}

export function topNotes(list: NoteHit[], n: number): NoteHit[] {
  return [...list].sort((a, b) => b.count - a.count || b.lastAt - a.lastAt).slice(0, n)
}

export function bySource(list: NoteHit[]): { source: string; count: number }[] {
  const sums = new Map<string, number>()
  for (const n of list) sums.set(n.source, (sums.get(n.source) ?? 0) + n.count)

  return [...sums].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count)
}

function colorFor(source: string, sources: string[]): string {
  if (source === MEMORY_SOURCE) return PALETTE[0] ?? '#4f7cff'
  const i = sources.filter(s => s !== MEMORY_SOURCE).indexOf(source)

  return PALETTE[1 + (i % (PALETTE.length - 1))] ?? '#888888'
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function clip(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

/** A horizontal bar chart: a stacked bar by source, then the top notes. */
export function chartSvg(list: NoteHit[], width = 320): string {
  const top = topNotes(list, 10)
  const groups = bySource(list)
  const sources = groups.map(g => g.source)
  const total = groups.reduce((a, g) => a + g.count, 0)
  const max = Math.max(1, ...top.map(n => n.count))
  const pad = 8
  const inner = width - pad * 2
  const rowH = 30
  const legendRows = Math.ceil(groups.length / 2)
  const headH = 14 + 10 + legendRows * 16 + 8
  const height = headH + top.length * rowH + pad
  const parts: string[] = []

  let x = pad
  for (const g of groups) {
    const w = Math.max(2, (g.count / total) * inner)
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${pad}" width="${w.toFixed(1)}" height="10" rx="2" fill="${colorFor(g.source, sources)}"><title>${esc(g.source)}: ${g.count}</title></rect>`,
    )
    x += w
  }
  groups.forEach((g, i) => {
    const lx = pad + (i % 2) * (inner / 2)
    const ly = pad + 24 + Math.floor(i / 2) * 16
    parts.push(
      `<rect x="${lx}" y="${ly - 8}" width="8" height="8" rx="2" fill="${colorFor(g.source, sources)}"/>`,
      `<text x="${lx + 12}" y="${ly}" class="m">${esc(clip(g.source, 22))} · ${g.count}</text>`,
    )
  })
  top.forEach((n, i) => {
    const y = headH + i * rowH
    const w = Math.max(3, (n.count / max) * (inner - 28))
    parts.push(
      `<text x="${pad}" y="${y + 10}" class="t">${esc(clip(n.label, 44))}</text>`,
      `<rect x="${pad}" y="${y + 15}" width="${w.toFixed(1)}" height="8" rx="2" fill="${colorFor(n.source, sources)}"><title>${esc(n.path)}</title></rect>`,
      `<text x="${(pad + w + 6).toFixed(1)}" y="${y + 23}" class="m">${n.count}</text>`,
    )
  })

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    '<style>.t{font:12px -apple-system,system-ui,sans-serif;fill:#1f1f1f}.m{font:11px -apple-system,system-ui,sans-serif;fill:#6b6b6b}@media (prefers-color-scheme:dark){.t{fill:#ececec}.m{fill:#a0a0a0}}</style>',
    ...parts,
    '</svg>',
  ].join('')
}

/** The terminal's stand-in for the chart: one text bar per note. */
export function textBar(count: number, max: number, cells = 12): string {
  const n = Math.max(1, Math.round((count / Math.max(1, max)) * cells))

  return '█'.repeat(n)
}

export function ago(then: number, now: number): string {
  const min = Math.max(0, Math.round((now - then) / 60000))
  if (min < 1) return 'agora'
  if (min < 60) return `${min} min`

  return `${Math.round(min / 60)} h`
}
