import { describe, expect, mock, test } from 'claude-code/testing'

import type { Task } from '../types'
import { addTasks, isAllClosed, makeTask, moveTask, renderList } from '../hooks/model'
import { formatFromAnswers, localPlan, planFromAnswers } from '../hooks/plan'
import { buildReport, render, slug } from '../hooks/report'
import { EMPTY_BOARD } from '../hooks/model'

const PROPS = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 30,
  bodyColumns: 100,
  scroll: { offset: 0, bodyRows: 30 },
  view: {},
} as const

const SET = 'mcp__task-board__set_tasks'
const GET = 'mcp__task-board__get_tasks'
const UPDATE = 'mcp__task-board__update_task'
const FINISH = 'mcp__task-board__finish_board'

describe('modelo', () => {
  test('adiciona sem duplicar e reordena', () => {
    const first = addTasks([], [{ title: 'Trocar banner' }, { title: 'Corrigir rodapé' }])
    const again = addTasks(first.tasks, [{ title: ' trocar BANNER ' }, { title: 'Novo menu' }])
    expect(again.added.length).toBe(1)
    expect(again.tasks.map(t => t.id).join(',')).toBe('t1,t2,t3')

    const moved = moveTask(again.tasks, 't3', -1)
    expect(moved.map(t => t.id).join(',')).toBe('t1,t3,t2')
    expect(moveTask(moved, 't1', -1).map(t => t.id).join(',')).toBe('t1,t3,t2')
  })

  test('fecha só quando tudo está feito ou ignorado', () => {
    const a: Task = { ...makeTask('t1', 'a'), status: 'done' }
    const b: Task = { ...makeTask('t2', 'b'), status: 'skipped' }
    expect(isAllClosed([a, b])).toBe(true)
    expect(isAllClosed([a, makeTask('t3', 'c')])).toBe(false)
    expect(isAllClosed([])).toBe(false)
  })
})

describe('plano', () => {
  test('sem TypeSafe cai na regra local, com baixa confiança', () => {
    const plan = localPlan({ title: 'Trocar o texto em todas as páginas PT/EN/ES', details: '' })
    expect(plan.approach).toBe('bulk_apply')
    expect(plan.source).toBe('local')
    expect(plan.needsApproval).toBe(true)
    expect(planFromAnswers({ title: 'x', details: '' }, null).source).toBe('local')
  })

  test('resposta do TypeSafe vira plano com alternativa e aprovação', () => {
    const plan = planFromAnswers(
      { title: 'Criar seção de depoimentos', details: '' },
      {
        approach: { choice: 'build_new', confidence: 0.82, probabilities: { build_new: 0.82, direct_edit: 0.12, from_source: 0.06 } },
        risk: { choice: 'low' },
        ambiguous: { noul: 0.1 },
        live: { noul: 0.2 },
      },
    )
    expect(plan.approach).toBe('build_new')
    expect(plan.source).toBe('typesafe')
    expect(plan.needsApproval).toBe(true)
    expect(plan.alternative).toBeUndefined()
  })

  test('o formato recomendado vem do TypeSafe, ou md para listas curtas', () => {
    const tasks = [makeTask('t1', 'a')]
    expect(formatFromAnswers(tasks, null).format).toBe('md')
    expect(formatFromAnswers(tasks, { format: { choice: 'docx', probabilities: { docx: 0.7, md: 0.2 } } }).format).toBe('docx')
  })
})

describe('relatório', () => {
  const tasks: Task[] = [
    { ...makeTask('t1', 'Trocar banner', 'Banner da home'), status: 'done', note: 'Banner trocado e conferido em mobile.' },
    { ...makeTask('t2', 'Rodapé; "novo"'), status: 'skipped', note: 'Fora de escopo.' },
  ]
  const report = buildReport({ ...EMPTY_BOARD, title: 'Construlev — ajustes' }, tasks, 1_700_000_000_000)

  test('cada formato carrega título, notas e contagem', () => {
    expect(render('md', report)).toContain('# Construlev — ajustes')
    expect(render('md', report)).toContain('Banner trocado e conferido em mobile.')
    expect(render('html', report)).toContain('<h1>Construlev — ajustes</h1>')
    expect(render('txt', report)).toContain('1. Trocar banner [concluída]')
    expect(JSON.parse(render('json', report)).counts.done).toBe(1)
  })

  test('csv usa ; e escapa aspas', () => {
    const csv = render('csv', report)
    expect(csv.startsWith('﻿ordem;tarefa;status')).toBe(true)
    expect(csv).toContain('"Rodapé; ""novo"""')
  })

  test('nome de arquivo sem acento nem símbolo', () => {
    expect(slug('Construlev — ajustes do site!')).toBe('construlev-ajustes-do-site')
    expect(slug('???')).toBe('tarefas')
  })

  test('lista como o modelo lê', () => {
    expect(renderList(tasks, false)).toContain('1. [t1] ● Trocar banner (concluída)')
  })
})

describe('ferramentas e quadro', () => {
  test('registra, planeja, atualiza e fecha o quadro', async ($, on) => {
    mock.env(on, {})
    mock.clock(on)
    const set = await $.tool.call({
      tool: SET,
      title: 'Construlev',
      tasks: [{ title: 'Trocar banner', details: 'Home' }, { title: 'Corrigir rodapé' }],
    })
    expect(set.deny).toBeUndefined()
    expect(String((set as { result?: unknown }).result)).toContain('2 task(s)')

    const got = await $.tool.call({ tool: GET })
    expect(String((got as { result?: unknown }).result)).toContain('[t1]')

    const missing = await $.tool.call({ tool: UPDATE, id: 't9', status: 'done' })
    expect(missing.deny).toContain('No task')

    await $.tool.call({ tool: UPDATE, id: 't1', status: 'done', note: 'Feito.' })
    const last = await $.tool.call({ tool: UPDATE, id: 't2', status: 'done', note: 'Feito também.' })
    expect(String((last as { result?: unknown }).result)).toContain('Every task is closed')

    const finish = await $.tool.call({ tool: FINISH, overview: 'Tudo certo.', follow_ups: ['Revisar em produção'] })
    expect(finish.deny).toBeUndefined()
  })

  test('o quadro desenha nas superfícies, expande e reordena', async ($, on) => {
    mock.env(on, {})
    const clock = mock.clock(on)
    await $.tool.call({ tool: SET, title: 'Construlev', mode: 'replace', tasks: [{ title: 'Primeira' }, { title: 'Segunda' }] })

    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ plugin: 'task-board', surface, component: 'AbovePrompt', props: PROPS })
      expect(await ui.find({ type: 'Text', text: /Tarefas/ })).toBeDefined()
      expect(await ui.find({ key: 't:t1' })).toBeDefined()

      await ui.press({ key: 't:t1' })
      await clock.advance(10)
      expect(await ui.find({ key: 'run:t1' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /regra local/ })).toBeDefined()
      await ui.press({ key: 't:t1' })
      expect(await ui.find({ key: 'run:t1' })).toBeUndefined()

      await ui.press({ key: 'dn:t1' })
      const got = await $.tool.call({ tool: GET })
      expect(String((got as { result?: unknown }).result).indexOf('[t2]')).toBeLessThan(String((got as { result?: unknown }).result).indexOf('[t1]'))
      await ui.press({ key: 'up:t1' })

      await ui.press({ key: 'min' })
      expect(await ui.find({ key: 't:t1' })).toBeUndefined()
      await ui.press({ key: 'min' })
      await ui.unmount()
    }
  })

  test('/tarefas com texto livre manda o pedido ao Claude para montar o quadro', async ($, on) => {
    mock.env(on, {})
    const clock = mock.clock(on)
    const sent: string[] = []
    on('prompt.submit', ($, e) => {
      sent.push(e.text)

      return { text: e.text }
    })

    const out = await $.command.run({ command: 'tarefas', args: 'ajustes urgentes antes de enviar a auditoria' } as never)
    expect(out.text).toContain('Montando o quadro')
    await clock.advance(10)
    expect(sent.length).toBe(1)
    expect(sent[0]).toContain('mcp__task-board__set_tasks')
    expect(sent[0]).toContain('Pedido: ajustes urgentes antes de enviar a auditoria')

    const empty = await $.command.run({ command: 'tarefas', args: '' } as never)
    expect(empty.text).toContain('Dica: /tarefas <o que fazer>')
  })
})
