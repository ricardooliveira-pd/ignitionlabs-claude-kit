export type TaskStatus = 'todo' | 'doing' | 'done' | 'skipped'

export type Approach =
  | 'direct_edit'
  | 'investigate_first'
  | 'build_new'
  | 'bulk_apply'
  | 'from_source'
  | 'needs_decision'
  | 'audit_only'

export type Risk = 'low' | 'medium' | 'high'

export type ExportFormat = 'md' | 'html' | 'docx' | 'csv' | 'json' | 'txt'

/** O plano de ação escolhido para uma tarefa (pelo TypeSafe, ou pela regra local sem rede). */
export type Plan = {
  approach: Approach
  label: string
  confidence: number
  risk: Risk
  needsApproval: boolean
  isAmbiguous: boolean
  steps: string[]
  alternative?: { approach: Approach; label: string; probability: number }
  source: 'typesafe' | 'local'
}

export type Task = {
  id: string
  title: string
  details: string
  status: TaskStatus
  plan: Plan | null
  isPlanning: boolean
  note: string
  doneAt?: number
}

export type Board = {
  title: string
  startedAt: number | null
  isMinimized: boolean
  overview: string
  followUps: string[]
  closedAt: number | null
  recommendedFormat: ExportFormat | null
  formatOdds: Partial<Record<ExportFormat, number>>
  lastExport: { path: string; format: ExportFormat } | null
}

declare module 'claude-code' {
  interface PluginState {
    'task-board': {
      tasks: Task[]
      board: Board
      expanded: string[]
    }
  }
}
