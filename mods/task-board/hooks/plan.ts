import type { Approach, Board, ExportFormat, Plan, Risk, Task } from '../types'

export const API = 'https://api.typesafe.ai/v1/systemone'
const CONFIDENT = 0.6

type Template = { label: string; criterion: string; steps: string[] }

export const APPROACHES: Record<Approach, Template> = {
  direct_edit: {
    label: 'Edição pontual',
    criterion:
      'Edição pontual e direta: trocar texto, imagem, link ou estilo num lugar já conhecido, sem precisar investigar nada',
    steps: [
      'Localizar o alvo exato (página, widget ou arquivo), sem adivinhar seletor',
      'Aplicar só a mudança pedida, sem acrescentar conteúdo extra',
      'Conferir o resultado (desktop e mobile, quando for site)',
      'Registrar o que foi feito',
    ],
  },
  investigate_first: {
    label: 'Investigar antes de mexer',
    criterion:
      'Investigar antes: algo quebrado ou diferente do esperado, a causa é desconhecida e precisa inspecionar ao vivo, o código ou a página para achar a origem',
    steps: [
      'Reproduzir e inspecionar ao vivo para achar a origem (navegador, código)',
      'Apresentar o diagnóstico e a correção proposta',
      'Aplicar a correção',
      'Conferir o resultado e que nada ao redor quebrou',
    ],
  },
  build_new: {
    label: 'Criar algo novo',
    criterion:
      'Criar algo novo: página, seção, componente ou layout que ainda não existe e precisa ser desenhado e aprovado',
    steps: [
      'Checar se já existe template ou componente equivalente para reaproveitar',
      'Prototipar isolado (HTML local) e mostrar para aprovação',
      'Só depois de aprovado, implementar no destino',
      'Conferir o resultado em desktop e mobile',
    ],
  },
  bulk_apply: {
    label: 'Mudança em lote',
    criterion:
      'Mudança repetida em várias páginas, idiomas ou itens ao mesmo tempo, que pede levantar todos os alvos antes de aplicar',
    steps: [
      'Listar todos os alvos afetados (páginas, idiomas, itens) e a contagem',
      'Apresentar o plano de edição numerado e aguardar aprovação',
      'Aplicar em lote',
      'Rodar a mesma verificação em todos e provar que só sobrou o esperado',
    ],
  },
  from_source: {
    label: 'Seguir a fonte',
    criterion:
      'O conteúdo ou a especificação vem de uma fonte externa (briefing, planilha, PDF, print) que precisa ser lida inteira e seguida à risca',
    steps: [
      'Ler a fonte completa antes de começar',
      'Conferir a contagem de itens da fonte contra o que será feito',
      'Executar item a item, sem inventar o que a fonte não cobre',
      'Conferir o resultado contra a fonte',
    ],
  },
  needs_decision: {
    label: 'Perguntar antes',
    criterion:
      'Ambígua ou depende de uma escolha de design, conteúdo ou negócio que só o dono do projeto pode tomar',
    steps: [
      'Resumir a dúvida numa pergunta objetiva, com o efeito visível de cada opção',
      'Aguardar a decisão antes de mexer em qualquer coisa',
      'Executar conforme a decisão',
    ],
  },
  audit_only: {
    label: 'Auditar sem alterar',
    criterion:
      'Auditoria, revisão, QA ou análise: levantar e reportar o estado atual sem alterar nada',
    steps: [
      'Levantar o estado atual sem alterar nada',
      'Reportar os achados, do mais ao menos grave',
      'Propor as correções e aguardar o que executar',
    ],
  },
}

const RISKS: Record<Risk, string> = {
  low: 'Reversível e restrito: texto, estilo ou conteúdo isolado, fácil de desfazer',
  medium: 'Afeta vários pontos ou algo visível ao público, mas dá para reverter',
  high: 'Irreversível ou de alto impacto: apaga dados, altera estrutura compartilhada, publica no ar ou muda configuração global',
}

export const FORMATS: Record<ExportFormat, { label: string; criterion: string }> = {
  md: { label: 'Markdown', criterion: 'Notas e registro técnico para guardar no Obsidian ou no repositório' },
  html: { label: 'HTML', criterion: 'Relatório visual para abrir no navegador ou mandar ao cliente' },
  docx: { label: 'Word', criterion: 'Documento Word para entregar ou aprovar com cliente ou gestor' },
  csv: { label: 'Planilha', criterion: 'Planilha com uma linha por tarefa para acompanhamento e filtros' },
  json: { label: 'JSON', criterion: 'Dados estruturados para outro sistema ou automação' },
  txt: { label: 'Texto', criterion: 'Texto simples para colar em e-mail ou chat' },
}

export const FORMAT_ORDER: readonly ExportFormat[] = ['md', 'html', 'docx', 'csv', 'json', 'txt']

export type Answers = Record<string, { choice?: string; confidence?: number; probabilities?: Record<string, number>; noul?: number }>

const criteria = <K extends string>(table: Record<K, { criterion: string }>) =>
  Object.fromEntries(Object.entries<{ criterion: string }>(table).map(([k, v]) => [k, v.criterion]))

function buildPlan(
  approach: Approach,
  confidence: number,
  risk: Risk,
  isAmbiguous: boolean,
  isLive: boolean,
  source: Plan['source'],
  alternative?: Plan['alternative'],
): Plan {
  const needsApproval =
    isAmbiguous ||
    isLive ||
    risk === 'high' ||
    approach === 'build_new' ||
    approach === 'bulk_apply' ||
    approach === 'needs_decision'

  return {
    approach,
    label: APPROACHES[approach].label,
    confidence,
    risk,
    needsApproval,
    isAmbiguous,
    steps: APPROACHES[approach].steps,
    alternative,
    source,
  }
}

const LOCAL_RULES: readonly [Approach, RegExp][] = [
  ['bulk_apply', /\b(todas|todos|cada|em lote|idiomas|pt\/en\/es|todas as p[aá]ginas)\b/i],
  ['audit_only', /\b(auditar|auditoria|revisar|revis[aã]o|analisar|an[aá]lise|qa|diagn[oó]stico)\b/i],
  ['investigate_first', /\b(bug|erro|quebrad[oa]|n[aã]o funciona|sumiu|desalinhad[oa]|investigar)\b/i],
  ['build_new', /\b(criar|nov[oa]|adicionar se[cç][aã]o|construir|layout)\b/i],
  ['from_source', /\b(briefing|planilha|pdf|conforme o documento|print)\b/i],
  ['needs_decision', /\b(decidir|definir|escolher|\?)/i],
]

/** Sem chave ou rede: escolhe pela redação da tarefa, com confiança baixa e dizendo que foi regra local. */
export function localPlan(task: Pick<Task, 'title' | 'details'>): Plan {
  const haystack = `${task.title} ${task.details}`
  const hit = LOCAL_RULES.find(([, re]) => re.test(haystack))

  return buildPlan(hit?.[0] ?? 'direct_edit', hit === undefined ? 0.35 : 0.45, 'medium', false, false, 'local')
}

/** O que se pergunta ao TypeSafe sobre uma tarefa: o estado e as quatro perguntas. */
export function planQuestions(task: Pick<Task, 'title' | 'details'>, boardTitle: string) {
  return {
    state: { task: { title: task.title, details: task.details.slice(0, 3000) }, project: boardTitle },
    questions: {
      approach: {
        type: 'choice',
        instructions: 'Qual o melhor plano de ação para executar `task` com qualidade e sem retrabalho?',
        criteria: criteria(APPROACHES),
      },
      risk: {
        type: 'choice',
        instructions: 'Qual o risco de executar `task`?',
        criteria: RISKS,
      },
      ambiguous: {
        type: 'noul',
        instructions: 'A tarefa descrita em `task` é ambígua ou depende de uma decisão que só o dono do projeto pode tomar?',
      },
      live: {
        type: 'noul',
        instructions: 'Executar `task` altera algo já publicado no ar ou compartilhado por muitas páginas?',
      },
    },
  }
}

/** A resposta do TypeSafe virou plano; sem resposta (ou resposta fora do esperado), a regra local. */
export function planFromAnswers(task: Pick<Task, 'title' | 'details'>, answers: Answers | null): Plan {
  const asked = answers?.approach
  const picked = asked?.choice
  if (answers === null || asked === undefined || picked === undefined || !(picked in APPROACHES)) return localPlan(task)

  const approach = picked as Approach
  const odds = Object.entries(asked.probabilities ?? {})
    .filter(([k]) => k !== approach && k in APPROACHES)
    .sort((a, b) => b[1] - a[1])[0]
  const risk = (answers.risk?.choice ?? 'medium') in RISKS ? (answers.risk?.choice as Risk) : 'medium'
  const alternative =
    odds !== undefined && odds[1] >= 0.2
      ? { approach: odds[0] as Approach, label: APPROACHES[odds[0] as Approach].label, probability: round(odds[1]) }
      : undefined

  return buildPlan(
    approach,
    round(asked.confidence ?? 0),
    risk,
    (answers.ambiguous?.noul ?? 0) > 0.5,
    (answers.live?.noul ?? 0) > 0.5,
    'typesafe',
    alternative,
  )
}

export const isConfident = (plan: Plan): boolean => plan.confidence >= CONFIDENT

function round(n: number): number {
  return Math.round(n * 100) / 100
}

/** O formato de exportação que mais combina com este conjunto de tarefas. */
export function localFormat(tasks: readonly Task[]): ExportFormat {
  return tasks.length > 8 ? 'csv' : 'md'
}

export function formatQuestions(board: Board, tasks: readonly Task[]) {
  return {
    state: {
      project: board.title,
      overview: board.overview,
      tasks: tasks.map(t => ({ title: t.title, status: t.status, approach: t.plan?.label ?? '' })),
    },
    questions: {
      format: {
        type: 'choice',
        instructions: 'Em que formato faz mais sentido entregar o resumo do que foi feito nestas tarefas (`tasks`)?',
        criteria: criteria(FORMATS),
      },
    },
  }
}

export function formatFromAnswers(
  tasks: readonly Task[],
  answers: Answers | null,
): { format: ExportFormat; odds: Partial<Record<ExportFormat, number>> } {
  const asked = answers?.format
  const picked = asked?.choice
  if (answers === null || asked === undefined || picked === undefined || !(picked in FORMATS)) {
    return { format: localFormat(tasks), odds: {} }
  }
  const odds: Partial<Record<ExportFormat, number>> = {}
  for (const [k, v] of Object.entries(asked.probabilities ?? {})) {
    if (k in FORMATS) odds[k as ExportFormat] = round(v)
  }

  return { format: picked as ExportFormat, odds }
}
