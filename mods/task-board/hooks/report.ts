import type { Board, ExportFormat, Task } from '../types'

import { STATUS_LABEL, progress, stamp } from './model'

export type Report = {
  title: string
  startedAt: number | null
  closedAt: number
  overview: string
  followUps: string[]
  counts: { done: number; skipped: number; total: number }
  tasks: Task[]
}

export const EXTENSION: Record<ExportFormat, string> = {
  md: 'md',
  html: 'html',
  docx: 'docx',
  csv: 'csv',
  json: 'json',
  txt: 'txt',
}

export function buildReport(board: Board, tasks: readonly Task[], now: number): Report {
  const { done, closed, total } = progress(tasks)
  const skipped = closed - done
  const fallback = `${done} de ${total} tarefas concluídas${skipped > 0 ? `, ${skipped} ignorada${skipped > 1 ? 's' : ''}` : ''}.`

  return {
    title: board.title !== '' ? board.title : 'Resumo de tarefas',
    startedAt: board.startedAt,
    closedAt: board.closedAt ?? now,
    overview: board.overview !== '' ? board.overview : fallback,
    followUps: board.followUps,
    counts: { done, skipped, total },
    tasks: [...tasks],
  }
}

export function slug(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)

  return base === '' ? 'tarefas' : base
}

function period(r: Report): string {
  return r.startedAt === null ? stamp(r.closedAt) : `${stamp(r.startedAt)} → ${stamp(r.closedAt)}`
}

function planLine(t: Task): string {
  if (t.plan === null) return ''
  const p = t.plan

  return `${p.label} · risco ${p.risk}${p.source === 'typesafe' ? ` · TypeSafe ${Math.round(p.confidence * 100)}%` : ' · regra local'}`
}

export function toMarkdown(r: Report): string {
  const out = [`# ${r.title}`, '', `_${period(r)}_`, '', '## Resumo', '', r.overview, '']
  out.push(`**${r.counts.done}** de **${r.counts.total}** concluídas` + (r.counts.skipped > 0 ? ` · ${r.counts.skipped} ignorada(s)` : ''), '')
  out.push('## Tarefas', '')
  r.tasks.forEach((t, i) => {
    out.push(`### ${i + 1}. ${t.title}`, '', `- Status: ${STATUS_LABEL[t.status]}`)
    if (t.plan !== null) out.push(`- Abordagem: ${planLine(t)}`)
    if (t.details !== '') out.push(`- Pedido: ${t.details.replace(/\n+/g, ' ')}`)
    out.push(`- O que foi feito: ${t.note !== '' ? t.note : '—'}`, '')
  })
  if (r.followUps.length > 0) {
    out.push('## Pendências', '', ...r.followUps.map(f => `- ${f}`), '')
  }

  return out.join('\n')
}

export function toText(r: Report): string {
  const out = [r.title, period(r), '', r.overview, '']
  r.tasks.forEach((t, i) => {
    out.push(`${i + 1}. ${t.title} [${STATUS_LABEL[t.status]}]`)
    if (t.note !== '') out.push(`   ${t.note}`)
  })
  if (r.followUps.length > 0) out.push('', 'Pendências:', ...r.followUps.map(f => `- ${f}`))

  return out.join('\n') + '\n'
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const STATUS_COLOR: Record<Task['status'], string> = {
  done: '#1a7f4b',
  doing: '#b26a00',
  todo: '#6b7280',
  skipped: '#6b7280',
}

export function toHtml(r: Report): string {
  const rows = r.tasks
    .map(
      (t, i) => `<section>
<h3>${i + 1}. ${esc(t.title)} <span class="s" style="color:${STATUS_COLOR[t.status]}">${esc(STATUS_LABEL[t.status])}</span></h3>
${t.plan !== null ? `<p class="m">${esc(planLine(t))}</p>` : ''}
${t.details !== '' ? `<p><b>Pedido:</b> ${esc(t.details)}</p>` : ''}
<p><b>O que foi feito:</b> ${t.note !== '' ? esc(t.note) : '—'}</p>
</section>`,
    )
    .join('\n')
  const follow =
    r.followUps.length > 0 ? `<h2>Pendências</h2><ul>${r.followUps.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(r.title)}</title>
<style>
:root{color-scheme:light dark}
body{font:16px/1.55 -apple-system,system-ui,sans-serif;max-width:760px;margin:2.5rem auto;padding:0 1rem}
h1{margin-bottom:.1rem}.m{color:#6b7280;font-size:.9rem;margin:.1rem 0}
section{border-top:1px solid #8884;padding:.6rem 0}
.s{font-size:.8rem;font-weight:600;margin-left:.4rem}
.total{font-weight:600}
</style></head><body>
<h1>${esc(r.title)}</h1>
<p class="m">${esc(period(r))}</p>
<h2>Resumo</h2>
<p>${esc(r.overview)}</p>
<p class="total">${r.counts.done} de ${r.counts.total} concluídas${r.counts.skipped > 0 ? ` · ${r.counts.skipped} ignorada(s)` : ''}</p>
<h2>Tarefas</h2>
${rows}
${follow}
</body></html>
`
}

function cell(s: string): string {
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Ponto e vírgula e BOM, como o Excel em português espera. */
export function toCsv(r: Report): string {
  const head = ['ordem', 'tarefa', 'status', 'abordagem', 'risco', 'o que foi feito']
  const lines = r.tasks.map((t, i) =>
    [String(i + 1), t.title, STATUS_LABEL[t.status], t.plan?.label ?? '', t.plan?.risk ?? '', t.note].map(cell).join(';'),
  )

  return '﻿' + [head.join(';'), ...lines].join('\n') + '\n'
}

export function toJson(r: Report): string {
  return (
    JSON.stringify(
      {
        title: r.title,
        startedAt: r.startedAt,
        closedAt: r.closedAt,
        overview: r.overview,
        counts: r.counts,
        followUps: r.followUps,
        tasks: r.tasks.map((t, i) => ({
          order: i + 1,
          id: t.id,
          title: t.title,
          status: t.status,
          details: t.details,
          note: t.note,
          plan: t.plan,
        })),
      },
      null,
      2,
    ) + '\n'
  )
}

/** O conteúdo de cada formato; o docx sai do HTML (o conversor roda no host). */
export function render(format: ExportFormat, r: Report): string {
  switch (format) {
    case 'md':
      return toMarkdown(r)
    case 'txt':
      return toText(r)
    case 'csv':
      return toCsv(r)
    case 'json':
      return toJson(r)
    case 'html':
    case 'docx':
      return toHtml(r)
  }
}
