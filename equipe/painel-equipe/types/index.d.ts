export type Acao = { titulo: string; texto: string }

export type TipoDeTarefa = {
  slug: string
  arquivo: string
  nome: string
  assinatura: string[]
  acoes: Acao[]
}

export type Departamento = {
  nome: string
  pasta: string
  tipos: string
  entrada: string
  aprovados: string
  feedback: string
  dashboard: string
}

export type Estado = {
  departamento: Departamento | null
  departamentos: string[]
  pasta: string
  tipos: TipoDeTarefa[]
  fonteTipos: 'rede' | 'local' | 'nenhuma'
  reconhecido: string
  escolhido: string
  outro: string
  feedback: string
  aviso: string
}

declare module 'claude-code' {
  interface PluginState {
    'painel-equipe': { estado: Estado }
  }
}
