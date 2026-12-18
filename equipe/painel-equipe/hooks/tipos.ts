// Lógica pura do painel: ler a configuração do escritório e os arquivos de tipo de tarefa.
// Nada aqui toca o motor, para poder ser testado sozinho.

import type { Acao, Departamento, TipoDeTarefa } from '../types'

export type ConfigEquipe = {
  escritorio: string
  suporte: string
  raiz: string
  departamentos: Record<string, { pasta: string; dashboard: string }>
}

export const CONFIG_PADRAO: ConfigEquipe = {
  escritorio: 'o escritório',
  suporte: 'a pessoa responsável pela TI',
  raiz: 'Z:/CLAUDE',
  departamentos: {
    Equipe: { pasta: 'Equipe', dashboard: '' },
  },
}

export function lerConfig(texto: string): ConfigEquipe {
  try {
    const c = JSON.parse(texto) as Partial<ConfigEquipe>
    if (!c || typeof c.raiz !== 'string' || !c.departamentos) return CONFIG_PADRAO
    return {
      escritorio: typeof c.escritorio === 'string' && c.escritorio.trim() ? c.escritorio : CONFIG_PADRAO.escritorio,
      suporte: typeof c.suporte === 'string' && c.suporte.trim() ? c.suporte : CONFIG_PADRAO.suporte,
      raiz: c.raiz,
      departamentos: c.departamentos,
    }
  } catch {
    return CONFIG_PADRAO
  }
}

export function departamento(config: ConfigEquipe, nome: string): Departamento | null {
  const d = config.departamentos[nome]
  if (!d) return null
  const base = `${juntar(config.raiz, d.pasta)}`
  return {
    nome,
    pasta: base,
    tipos: juntar(base, 'tipos-de-tarefa'),
    entrada: juntar(base, 'aprendizados/entrada'),
    aprovados: juntar(base, 'aprendizados/aprovados'),
    feedback: juntar(base, 'feedback'),
    dashboard: d.dashboard,
  }
}

export function juntar(a: string, b: string): string {
  return `${a.replace(/[\\/]+$/, '')}/${b.replace(/^[\\/]+/, '')}`
}

// Caminho como o colaborador vê no Windows.
export function windows(p: string): string {
  return p.replace(/\//g, '\\')
}

// Arquivo de tipo de tarefa (markdown). O painel lê só:
//   Nome: <nome>
//   Assinatura: <arquivo>; <pasta/arquivo>   (opcional; arquivos que sempre existem na pasta)
//   ## Ações prontas  -> cada "### título" seguido do texto do pedido
// O resto do arquivo é para o Claude ler.
export function lerTipo(slug: string, arquivo: string, texto: string): TipoDeTarefa {
  const linhas = texto.split(/\r?\n/)
  let nome = slug
  let assinatura: string[] = []
  const acoes: Acao[] = []
  let naSecao = false
  let atual: Acao | null = null

  for (const linha of linhas) {
    const n = /^Nome:\s*(.+?)\s*$/i.exec(linha)
    if (n?.[1] && nome === slug) nome = n[1]
    const a = /^Assinatura:\s*(.+?)\s*$/i.exec(linha)
    if (a?.[1]) assinatura = a[1].split(';').map(s => s.trim()).filter(Boolean)

    if (/^##\s+/.test(linha) && !/^###/.test(linha)) {
      if (atual) acoes.push(atual)
      atual = null
      naSecao = /^##\s+Ações prontas/i.test(linha)
      continue
    }
    if (!naSecao) continue
    const t = /^###\s+(.+?)\s*$/.exec(linha)
    if (t?.[1]) {
      if (atual) acoes.push(atual)
      atual = { titulo: t[1], texto: '' }
      continue
    }
    if (atual && linha.trim() !== '') atual.texto = `${atual.texto} ${linha.trim()}`.trim()
  }
  if (atual) acoes.push(atual)

  return { slug, arquivo, nome, assinatura, acoes: acoes.filter(x => x.texto !== '').slice(0, 8) }
}

export function ehTipo(nomeArquivo: string): boolean {
  return /\.md$/i.test(nomeArquivo) && !/^(leia-me|readme|_)/i.test(nomeArquivo)
}

export function slugDe(nomeArquivo: string): string {
  return nomeArquivo.replace(/\.md$/i, '')
}
