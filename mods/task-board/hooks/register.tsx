import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Board, ExportFormat, Task, TaskStatus } from '../types'

import {
  EMPTY_BOARD,
  STATUS_LABEL,
  addTasks,
  firstOpen,
  isAllClosed,
  isStatus,
  moveTask,
  patchTask,
  progress,
  renderList,
  stamp,
  text,
} from './model'
import {
  API,
  FORMATS,
  FORMAT_ORDER,
  formatFromAnswers,
  formatQuestions,
  isConfident,
  localPlan,
  planFromAnswers,
  planQuestions,
} from './plan'
import type { Answers } from './plan'
import { EXTENSION, buildReport, render, slug } from './report'

const tasksAtom = atom({ plugin: 'task-board', key: 'tasks' } as const, [])
const boardAtom = atom({ plugin: 'task-board', key: 'board' } as const, EMPTY_BOARD)
const expandedAtom = atom({ plugin: 'task-board', key: 'expanded' } as const, [])

const TOOL = {
  set: 'mcp__task-board__set_tasks',
  get: 'mcp__task-board__get_tasks',
  update: 'mcp__task-board__update_task',
  finish: 'mcp__task-board__finish_board',
} as const

const INSTRUCTIONS = `Task board (task-board plugin). The person sees a board above the prompt with the tasks of this conversation, can expand each one, reorder them and export a summary at the end.
- When the person hands you a list of several tasks (a briefing, a checklist, "fix these N things"), register them once with ${TOOL.set}: one entry per task, worded as the person wrote it (never invent tasks or details), \`details\` carrying that task's specifics, \`title\` the name of the briefing or project. A new, unrelated list uses mode "replace"; extra tasks added to the current list use mode "append" (the default).
- Before starting each task call ${TOOL.get}: the person may have reordered the tasks, and each task carries a plan chosen by TypeSafe (approach, risk, steps, whether to ask for approval first). Follow that plan together with the person's standing rules about confirming scope.
- Work in the board's order. Call ${TOOL.update} with status "doing" when you start and "done" when finished, with \`note\`: one or two sentences saying what was actually done (the final summary is built from these notes). Use "skipped" only when the person says so or the task is impossible, and say why in the note.
- When ${TOOL.update} reports that every task is closed, call ${TOOL.finish} with a short overview (3 to 6 lines: what was done, what is still pending) and follow_ups for anything left. Do not write an export file yourself: the person exports from the board, in the format that fits.
- Do not use the board for a single task or ordinary conversation.`

const kindOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

async function apiKey($: EngineInterface): Promise<string | undefined> {
  const fromEnv = await $.env.get('TYPESAFE_API_KEY')
  if (fromEnv !== undefined && fromEnv !== '') return fromEnv
  // O app desktop não herda o ~/.zshrc: ler a chave de lá, como os hooks do Jev.
  const home = await $.env.get('HOME')
  if (home === undefined) return undefined
  try {
    const rc = (await $.fs.read(`${home}/.zshrc`)) as string

    return /^\s*export\s+TYPESAFE_API_KEY=['"]?([^'"\s]+)/m.exec(rc)?.[1]
  } catch {
    return undefined
  }
}

/** Uma requisição ao TypeSafe com todas as perguntas juntas; null se a chave, a rede ou a API falharem. */
async function ask(
  $: EngineInterface,
  call: { state: unknown; questions: Record<string, unknown> },
): Promise<Answers | null> {
  const key = await apiKey($)
  if (key === undefined) return null
  try {
    const res = await $.http.fetch(API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: call.state, model: 'jev-latest', questions: call.questions }),
    })
    if (!res.ok) return null
    const out = JSON.parse(res.text) as { answers?: Answers }

    return out.answers ?? null
  } catch {
    return null
  }
}

let isPlanning = false
let isPicking = false

// ---- trabalho em segundo plano -------------------------------------------------

async function planPending($: EngineInterface): Promise<void> {
  if (isPlanning) return
  isPlanning = true
  try {
    for (;;) {
      const task = (await read($, tasksAtom)).find(t => t.plan === null && !t.isPlanning)
      if (task === undefined) break
      await update($, tasksAtom, list => patchTask(list, task.id, { isPlanning: true }))
      const board = await read($, boardAtom)
      const plan = planFromAnswers(task, await ask($, planQuestions(task, board.title)))
      await update($, tasksAtom, list => patchTask(list, task.id, { plan, isPlanning: false }))
    }
  } finally {
    isPlanning = false
  }
}

const kickPlanner = ($: EngineInterface): void => {
  $.clock.after(0, () => void planPending($))
}

async function pickFormat($: EngineInterface): Promise<void> {
  if (isPicking) return
  isPicking = true
  try {
    const [tasks, board] = [await read($, tasksAtom), await read($, boardAtom)]
    const { format, odds } = formatFromAnswers(tasks, await ask($, formatQuestions(board, tasks)))
    await update($, boardAtom, b => ({ ...b, recommendedFormat: format, formatOdds: odds }))
  } finally {
    isPicking = false
  }
}

const kickFormat = ($: EngineInterface): void => {
  $.clock.after(0, () => void pickFormat($))
}

// ---- ações (botões, comandos e ferramentas passam pelas mesmas) ----------------

async function closeBoard($: EngineInterface, isQuiet = false): Promise<void> {
  const now = await $.clock.now()
  await update($, boardAtom, b => ({ ...b, closedAt: now, recommendedFormat: null, formatOdds: {} }))
  if (!isQuiet) $.ui.toast('Tarefas concluídas: resumo pronto no quadro')
  kickFormat($)
}

/** Depois de qualquer mudança nas tarefas: fecha o quadro quando tudo termina, reabre se voltou algo. */
async function afterChange($: EngineInterface): Promise<void> {
  const [tasks, board] = [await read($, tasksAtom), await read($, boardAtom)]
  if (isAllClosed(tasks) && board.closedAt === null) {
    await closeBoard($)
  } else if (!isAllClosed(tasks) && board.closedAt !== null) {
    await update($, boardAtom, b => ({ ...b, closedAt: null }))
  }
}

async function patch($: EngineInterface, id: string, change: Partial<Task>): Promise<void> {
  const now = await $.clock.now()
  const isClosing = change.status === 'done' || change.status === 'skipped'
  await update($, tasksAtom, list =>
    patchTask(list, id, change.status === undefined ? change : { ...change, doneAt: isClosing ? now : undefined }),
  )
  await update($, boardAtom, b => ({ ...b, startedAt: b.startedAt ?? now }))
  await afterChange($)
}

async function reset($: EngineInterface): Promise<void> {
  await update($, tasksAtom, () => [])
  await update($, boardAtom, () => EMPTY_BOARD)
  await update($, expandedAtom, () => [])
}

async function exportReport($: EngineInterface, format: ExportFormat): Promise<string | undefined> {
  const [tasks, board] = [await read($, tasksAtom), await read($, boardAtom)]
  const now = await $.clock.now()
  const report = buildReport(board, tasks, now)
  const dir = `${await $.session.cwd()}/resumos-tarefas`
  const name = `${slug(report.title)}-${stamp(now).replace(/\D/g, '').replace(/^(\d{8})/, '$1-')}`
  const path = `${dir}/${name}.${EXTENSION[format]}`
  try {
    if (format === 'docx') {
      const tmp = (await $.env.get('TMPDIR')) ?? '/tmp'
      const html = `${tmp.replace(/\/$/, '')}/${name}.html`
      await $.fs.write(html, render('html', report))
      await $.process.run(['mkdir', '-p', dir])
      const out = await $.process.run(['textutil', '-convert', 'docx', '-output', path, html])
      if (out.exitCode !== 0) throw new Error(out.stderr.trim() || 'textutil falhou')
    } else {
      await $.fs.write(path, render(format, report))
    }
  } catch (error) {
    $.ui.toast(`Não consegui exportar em ${FORMATS[format].label}: ${error instanceof Error ? error.message : String(error)}`)

    return undefined
  }
  await update($, boardAtom, b => ({ ...b, lastExport: { path, format } }))
  $.ui.toast(`Resumo salvo em ${path}`)

  return path
}

async function open($: EngineInterface, path: string): Promise<void> {
  try {
    await $.process.run(['open', path])
  } catch {
    $.ui.toast(`Abra manualmente: ${path}`)
  }
}

async function runTask($: EngineInterface, task: Task): Promise<void> {
  await patch($, task.id, { status: 'doing' })
  const plan = task.plan ?? localPlan(task)
  const lines = [
    `Execute a tarefa [${task.id}] do quadro de tarefas: ${task.title}`,
    task.details !== '' ? `Detalhes: ${task.details}` : '',
    `Plano escolhido (${plan.label}):`,
    ...plan.steps.map((s, i) => `${i + 1}) ${s}`),
    plan.needsApproval ? 'Antes de alterar qualquer coisa, apresente o plano de edição e aguarde minha aprovação.' : '',
    `Marque a tarefa com ${TOOL.update} ao terminar, com uma nota do que foi feito.`,
  ]
  await $.prompt.submit({ text: lines.filter(l => l !== '').join('\n') })
}

export const register: Register = on => {
  // ---- sessão, comando e ferramentas --------------------------------------------

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'tarefas',
      description: 'Quadro de tarefas da conversa: listar, adicionar, planejar, resumir e exportar',
      argumentHint: 'add <título> | planejar | resumo | exportar <formato> | limpar',
    })
    await $.tool.register({
      name: 'set_tasks',
      description:
        'Registers the tasks of a briefing or checklist on the task board the person sees above the prompt. Use when the person hands over a list of several tasks. Tasks with a title already on the board are skipped.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Name of the briefing or project.' },
          mode: { type: 'string', enum: ['append', 'replace'], description: 'append (default) adds to the current list; replace starts a new one.' },
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Short task title, as the person wrote it.' },
                details: { type: 'string', description: 'The specifics of that task from the briefing.' },
              },
              required: ['title'],
            },
          },
        },
        required: ['tasks'],
      },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'get_tasks',
      description:
        'Reads the task board in its current order (the person may have reordered it), with each task\'s status and the plan TypeSafe chose for it. Call before starting each task.',
      isDeferred: false,
    })
    await $.tool.register({
      name: 'update_task',
      description:
        'Updates one task on the board: status (todo, doing, done, skipped) and a note saying what was actually done. Call with doing when starting a task and done when finished.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The task id, such as t3.' },
          status: { type: 'string', enum: ['todo', 'doing', 'done', 'skipped'] },
          note: { type: 'string', description: 'One or two sentences on what was done (feeds the final summary).' },
        },
        required: ['id'],
      },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'finish_board',
      description:
        'Writes the closing summary of the task board once every task is done or skipped: a short overview and any follow-ups. The person exports it from the board.',
      inputSchema: {
        type: 'object',
        properties: {
          overview: { type: 'string', description: '3 to 6 lines: what was done and what is pending.' },
          follow_ups: { type: 'array', items: { type: 'string' }, description: 'Anything left to do.' },
        },
        required: ['overview'],
      },
      isDeferred: false,
    })
    // Uma recarga do módulo interrompe o plano em curso: devolve as tarefas à fila.
    await update($, tasksAtom, list => list.map(t => (t.isPlanning ? { ...t, isPlanning: false } : t)))
    kickPlanner($)

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') await reset($)

    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)

    return { sections: [...composed.sections, { id: 'task-board:instructions', text: INSTRUCTIONS, scope: 'session' }] }
  })

  on('command.run', { command: 'tarefas' }, async ($, e) => {
    const [verb = '', ...rest] = e.args.trim().split(/\s+/)
    const argument = e.args.trim().slice(verb.length).trim()
    const tasks = await read($, tasksAtom)

    switch (verb.toLowerCase()) {
      case '':
      case 'listar': {
        await update($, boardAtom, b => ({ ...b, isMinimized: false }))
        const hint = '\n\nDica: /tarefas <o que fazer> monta o quadro a partir do seu pedido; /tarefas add <título> acrescenta uma tarefa.'

        return { text: tasks.length === 0 ? `O quadro está vazio.${hint}` : renderList(tasks, true) }
      }
      case 'add': {
        const [title = '', details = ''] = argument.split('|').map(s => s.trim())
        if (title === '') return { text: 'Uso: /tarefas add <título> [| detalhes]' }
        const added = addTasks(tasks, [{ title, details }])
        if (added.added.length === 0) return { text: 'Essa tarefa já está no quadro.' }
        await update($, tasksAtom, () => added.tasks)
        const now = await $.clock.now()
        await update($, boardAtom, b => ({ ...b, startedAt: b.startedAt ?? now, closedAt: null }))
        kickPlanner($)

        return { text: `Adicionei [${added.added[0]?.id}] ${title}.` }
      }
      case 'planejar': {
        await update($, tasksAtom, list => list.map(t => ({ ...t, plan: null })))
        kickPlanner($)

        return { text: `Replanejando ${tasks.length} tarefa(s) com o TypeSafe.` }
      }
      case 'resumo': {
        if (tasks.length === 0) return { text: 'O quadro está vazio.' }
        await closeBoard($, true)

        return { text: 'Resumo montado no quadro. Escolha o formato de exportação nele ou use /tarefas exportar <formato>.' }
      }
      case 'exportar': {
        const board = await read($, boardAtom)
        const wanted = rest[0]?.toLowerCase() ?? board.recommendedFormat ?? 'md'
        const format = (FORMAT_ORDER as readonly string[]).includes(wanted) ? (wanted as ExportFormat) : undefined
        if (format === undefined) return { text: `Formatos: ${FORMAT_ORDER.join(', ')}.` }
        const path = await exportReport($, format)

        return { text: path === undefined ? 'Não foi possível exportar.' : `Resumo salvo em ${path}` }
      }
      case 'limpar': {
        await reset($)

        return { text: 'Quadro limpo.' }
      }
      case 'recolher':
      case 'abrir': {
        await update($, boardAtom, b => ({ ...b, isMinimized: verb.toLowerCase() === 'recolher' }))

        return { text: '' }
      }
      default: {
        // Texto livre: o pedido vira o quadro. O prompt sai depois deste comando terminar.
        const request = e.args.trim()
        const prompt = [
          `Monte o quadro de tarefas para este pedido: registre as tarefas com ${TOOL.set} (uma por item, nas palavras do pedido, sem inventar nada), siga o plano de cada uma e atualize o andamento com ${TOOL.update}. Conduza o trabalho como de costume, confirmando o escopo quando as minhas regras pedirem.`,
          '',
          `Pedido: ${request}`,
        ].join('\n')
        $.clock.after(0, () => void $.prompt.submit({ text: prompt }))

        return { text: 'Montando o quadro de tarefas a partir do seu pedido…' }
      }
    }
  })

  on('tool.call', { tool: 'mcp__task-board__set_tasks' }, async ($, e) => {
    const input = kindOf(e)
    const incoming = (Array.isArray(input.tasks) ? input.tasks : []).map(raw =>
      typeof raw === 'string' ? { title: raw, details: '' } : { title: text(kindOf(raw).title), details: text(kindOf(raw).details) },
    )
    if (incoming.length === 0) return { result: 'No tasks received: pass `tasks` with at least one title.' }

    const isReplace = input.mode === 'replace'
    const title = text(input.title)
    const now = await $.clock.now()
    const { tasks, added } = addTasks(isReplace ? [] : await read($, tasksAtom), incoming)
    await update($, tasksAtom, () => tasks)
    await update($, boardAtom, b => {
      const base = isReplace ? EMPTY_BOARD : b

      return { ...base, title: title !== '' ? title : base.title, startedAt: base.startedAt ?? now, closedAt: null }
    })
    if (isReplace) await update($, expandedAtom, () => [])
    kickPlanner($)

    return {
      result: `Board updated: ${tasks.length} task(s), ${added.length} new. Plans from TypeSafe appear on the board within seconds; call get_tasks before starting each task.\n${renderList(tasks, false)}`,
    }
  })

  on('tool.call', { tool: 'mcp__task-board__get_tasks' }, async $ => {
    const [tasks, board] = [await read($, tasksAtom), await read($, boardAtom)]
    const head = board.title !== '' ? `${board.title}\n` : ''

    return { result: head + renderList(tasks, true) }
  })

  on('tool.call', { tool: 'mcp__task-board__update_task' }, async ($, e) => {
    const input = kindOf(e)
    const id = text(input.id)
    const tasks = await read($, tasksAtom)
    if (!tasks.some(t => t.id === id)) {
      return { deny: `No task "${id}" on the board. Call get_tasks to see the ids.` }
    }
    const change: Partial<Task> = {}
    if (isStatus(input.status)) change.status = input.status
    if (typeof input.note === 'string') change.note = input.note.trim()
    await patch($, id, change)

    const after = await read($, tasksAtom)
    const { closed, total } = progress(after)
    const status = change.status !== undefined ? STATUS_LABEL[change.status as TaskStatus] : 'atualizada'
    const upcoming = firstOpen(after)
    const tail = isAllClosed(after)
      ? `Every task is closed. Call ${TOOL.finish} now with a short overview and any follow_ups.`
      : upcoming !== undefined
        ? `Next on the board: [${upcoming.id}] ${upcoming.title}`
        : ''

    return { result: `[${id}] ${status}. ${closed}/${total} closed. ${tail}`.trim() }
  })

  on('tool.call', { tool: 'mcp__task-board__finish_board' }, async ($, e) => {
    const input = kindOf(e)
    const overview = text(input.overview)
    if (overview === '') return { deny: 'Pass `overview`: a short summary of what was done.' }
    const followUps = (Array.isArray(input.follow_ups) ? input.follow_ups : []).map(text).filter(f => f !== '')
    const now = await $.clock.now()
    await update($, boardAtom, b => ({ ...b, overview, followUps, closedAt: b.closedAt ?? now, recommendedFormat: null, formatOdds: {} }))
    kickFormat($)

    return { result: 'Summary registered on the board. The person exports it from there, in the format that fits.' }
  })

  // ---- o quadro acima do prompt --------------------------------------------------

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const tasks = await read($, tasksAtom)
    if (e.props.hasSurvey || tasks.length === 0) return next(e)

    const board = await read($, boardAtom)
    const expanded = await read($, expandedAtom)
    const { Box, Button, Text } = $.ui.resolve(e)
    const { done, total } = progress(tasks)
    const current = firstOpen(tasks)
    const bar = total === 0 ? '' : '█'.repeat(Math.round((done / total) * 10)).padEnd(10, '░')

    const toggleOpen = (id: string) =>
      update($, expandedAtom, list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]))
    const riskColor = { low: 'success', medium: 'warning', high: 'error' } as const

    const glyph = (t: Task) =>
      t.status === 'done' ? (
        <Text color="success">●</Text>
      ) : t.status === 'doing' ? (
        <Text color="warning">◐</Text>
      ) : t.status === 'skipped' ? (
        <Text dimColor>⊘</Text>
      ) : (
        <Text>○</Text>
      )

    const detail = (t: Task) => {
      const plan = t.plan

      return (
        <Box key={`d:${t.id}`} flexDirection="column" paddingLeft={4}>
          {t.details !== '' && <Text>{t.details}</Text>}
          {t.isPlanning && <Text dimColor>planejando com o TypeSafe…</Text>}
          {plan === null && !t.isPlanning && <Text dimColor>sem plano ainda</Text>}
          {plan !== null && (
            <Box flexDirection="column">
              <Box>
                <Text bold>Plano: {plan.label}</Text>
                <Text dimColor>
                  {' '}
                  · {plan.source === 'typesafe' ? 'TypeSafe' : 'regra local'} {Math.round(plan.confidence * 100)}% · risco{' '}
                </Text>
                <Text color={riskColor[plan.risk]}>{plan.risk}</Text>
              </Box>
              {plan.needsApproval && <Text color="warning">pede aprovação antes de alterar</Text>}
              {!isConfident(plan) && <Text color="warning">confiança baixa: confirme o plano antes de executar</Text>}
              {plan.steps.map((step, i) => (
                <Text dimColor>
                  {i + 1}. {step}
                </Text>
              ))}
              {plan.alternative !== undefined && (
                <Text dimColor>
                  alternativa: {plan.alternative.label} ({Math.round(plan.alternative.probability * 100)}%)
                </Text>
              )}
            </Box>
          )}
          {t.note !== '' && <Text color="success">feito: {t.note}</Text>}
          <Box gap={1}>
            <Button key={`run:${t.id}`} label="▶ executar" onPress={() => runTask($, t)} />
            <Button
              key={`plan:${t.id}`}
              label="↻ replanejar"
              onPress={async () => {
                await update($, tasksAtom, list => patchTask(list, t.id, { plan: null }))
                kickPlanner($)
              }}
            />
            <Button
              key={`rm:${t.id}`}
              label="✕ remover"
              onPress={async () => {
                await update($, tasksAtom, list => list.filter(x => x.id !== t.id))
                await update($, expandedAtom, list => list.filter(x => x !== t.id))
                await afterChange($)
              }}
            />
          </Box>
        </Box>
      )
    }

    const row = (t: Task, i: number) => {
      const isOpen = expanded.includes(t.id)

      return (
        <Box key={`r:${t.id}`} flexDirection="column">
          <Box>
            <Box flexGrow={1} flexShrink={1}>
              <Button key={`t:${t.id}`} plain onPress={() => toggleOpen(t.id)}>
                {isOpen ? '▾' : '▸'} {glyph(t)} {i + 1}. {t.title}
              </Button>
            </Box>
            <Box gap={1}>
              {i > 0 ? (
                <Button key={`up:${t.id}`} plain label="↑" onPress={() => update($, tasksAtom, l => moveTask(l, t.id, -1))} />
              ) : (
                <Text dimColor>↑</Text>
              )}
              {i < tasks.length - 1 ? (
                <Button key={`dn:${t.id}`} plain label="↓" onPress={() => update($, tasksAtom, l => moveTask(l, t.id, 1))} />
              ) : (
                <Text dimColor>↓</Text>
              )}
              <Button
                key={`ok:${t.id}`}
                plain
                label={t.status === 'done' ? '↺' : '✓'}
                onPress={() => patch($, t.id, { status: t.status === 'done' ? 'todo' : 'done' })}
              />
            </Box>
          </Box>
          {isOpen && detail(t)}
        </Box>
      )
    }

    const summary = (b: Board) => (
      <Box key="summary" flexDirection="column" marginTop={1} borderStyle="single" borderColor="success" paddingX={1}>
        <Text bold color="success">
          Resumo
        </Text>
        <Text>{buildReport(b, tasks, b.closedAt ?? 0).overview}</Text>
        {b.followUps.map(f => (
          <Text dimColor>pendente: {f}</Text>
        ))}
        <Text dimColor>
          Exportar{b.recommendedFormat !== null ? ' (★ recomendado pelo TypeSafe)' : ''}:
        </Text>
        <Box gap={1} flexWrap="wrap">
          {FORMAT_ORDER.map(f => (
            <Button
              key={`fmt:${f}`}
              label={`${f === b.recommendedFormat ? '★ ' : ''}${FORMATS[f].label}`}
              variant={f === b.recommendedFormat ? 'primary' : 'secondary'}
              onPress={async () => {
                const path = await exportReport($, f)
                if (path !== undefined) await open($, path)
              }}
            />
          ))}
        </Box>
        {b.lastExport !== null && <Text dimColor>salvo em {b.lastExport.path}</Text>}
        <Box gap={1}>
          <Button key="reopen" label="reabrir" onPress={() => update($, boardAtom, x => ({ ...x, closedAt: null }))} />
          <Button key="clear" label="limpar quadro" onPress={() => reset($)} />
        </Box>
      </Box>
    )

    return (
      <Box flexDirection="column" borderStyle="round" borderColor="subtle" paddingX={1}>
        <Box>
          <Box flexGrow={1} flexShrink={1}>
            <Text bold>Tarefas </Text>
            <Text color={done === total ? 'success' : undefined}>{`${done}/${total} `}</Text>
            <Text color="success">{bar}</Text>
            {board.title !== '' && <Text dimColor>{` ${board.title}`}</Text>}
            {board.isMinimized && current !== undefined && <Text dimColor>{` · ${current.title}`}</Text>}
          </Box>
          <Button
            key="min"
            plain
            label={board.isMinimized ? '▸ abrir' : '▾ recolher'}
            onPress={() => update($, boardAtom, b => ({ ...b, isMinimized: !b.isMinimized }))}
          />
        </Box>
        {!board.isMinimized && tasks.map(row)}
        {!board.isMinimized && board.closedAt !== null && summary(board)}
      </Box>
    )
  })
}
