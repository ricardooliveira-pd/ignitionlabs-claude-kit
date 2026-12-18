import type { Board, Task, TaskStatus } from '../types'

export const EMPTY_BOARD: Board = {
  title: '',
  startedAt: null,
  isMinimized: false,
  overview: '',
  followUps: [],
  closedAt: null,
  recommendedFormat: null,
  formatOdds: {},
  lastExport: null,
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'a fazer',
  doing: 'em andamento',
  done: 'concluída',
  skipped: 'ignorada',
}

export const STATUS_GLYPH: Record<TaskStatus, string> = {
  todo: '○',
  doing: '◐',
  done: '●',
  skipped: '⊘',
}

const STATUSES: readonly string[] = ['todo', 'doing', 'done', 'skipped']

export function isStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && STATUSES.includes(value)
}

export function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalize(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function nextId(tasks: readonly Task[]): string {
  const top = tasks.reduce((n, t) => Math.max(n, Number(t.id.slice(1)) || 0), 0)

  return `t${top + 1}`
}

export function makeTask(id: string, title: string, details = ''): Task {
  return { id, title, details, status: 'todo', plan: null, isPlanning: false, note: '' }
}

/** Acrescenta as tarefas novas, pulando as que já existem com o mesmo título. */
export function addTasks(
  tasks: readonly Task[],
  incoming: readonly { title: string; details?: string }[],
): { tasks: Task[]; added: Task[] } {
  const seen = new Set(tasks.map(t => normalize(t.title)))
  const next = [...tasks]
  const added: Task[] = []

  for (const one of incoming) {
    const title = text(one.title)
    if (title === '' || seen.has(normalize(title))) continue
    seen.add(normalize(title))
    const task = makeTask(nextId(next), title, text(one.details))
    next.push(task)
    added.push(task)
  }

  return { tasks: next, added }
}

export function moveTask(tasks: readonly Task[], id: string, delta: -1 | 1): Task[] {
  const from = tasks.findIndex(t => t.id === id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= tasks.length) return [...tasks]
  const next = [...tasks]
  const picked = next.splice(from, 1)[0]
  if (picked === undefined) return [...tasks]
  next.splice(to, 0, picked)

  return next
}

export function patchTask(tasks: readonly Task[], id: string, patch: Partial<Task>): Task[] {
  return tasks.map(t => (t.id === id ? { ...t, ...patch } : t))
}

export function progress(tasks: readonly Task[]): { done: number; closed: number; total: number } {
  return {
    done: tasks.filter(t => t.status === 'done').length,
    closed: tasks.filter(t => t.status === 'done' || t.status === 'skipped').length,
    total: tasks.length,
  }
}

export function isAllClosed(tasks: readonly Task[]): boolean {
  return tasks.length > 0 && tasks.every(t => t.status === 'done' || t.status === 'skipped')
}

export function firstOpen(tasks: readonly Task[]): Task | undefined {
  return tasks.find(t => t.status === 'doing') ?? tasks.find(t => t.status === 'todo')
}

/** A lista como o modelo (e o comando /tarefas) a lê: ordem, status e plano escolhido. */
export function renderList(tasks: readonly Task[], withPlan: boolean): string {
  if (tasks.length === 0) return 'O quadro está vazio.'

  return tasks
    .map((t, i) => {
      const head = `${i + 1}. [${t.id}] ${STATUS_GLYPH[t.status]} ${t.title} (${STATUS_LABEL[t.status]})`
      const lines = [head]
      if (t.details !== '') lines.push(`   detalhes: ${t.details}`)
      if (withPlan && t.plan !== null) {
        const p = t.plan
        lines.push(
          `   plano (${p.source === 'typesafe' ? 'TypeSafe' : 'regra local'}, ${Math.round(p.confidence * 100)}%): ${p.label}; risco ${p.risk}${p.needsApproval ? '; pedir aprovação antes de alterar' : ''}`,
        )
        p.steps.forEach((s, n) => lines.push(`     ${n + 1}) ${s}`))
      }
      if (t.note !== '') lines.push(`   feito: ${t.note}`)

      return lines.join('\n')
    })
    .join('\n')
}

export function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

export function stamp(ms: number): string {
  const d = new Date(ms)

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
