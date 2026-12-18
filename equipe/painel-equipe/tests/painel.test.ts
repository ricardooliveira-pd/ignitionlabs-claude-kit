import { describe, expect, test } from 'claude-code/testing'

import { primeiroAcesso, regras } from '../hooks/pedidos'
import { CONFIG_PADRAO, departamento, lerConfig, lerTipo } from '../hooks/tipos'

const CFG = lerConfig(JSON.stringify({
  escritorio: 'Silva & Souza',
  suporte: 'o Paulo da TI',
  raiz: 'Z:/CLAUDE',
  departamentos: { Fiscal: { pasta: 'Fiscal', dashboard: '' } },
}))

describe('configuração', () => {
  test('lê escritório, suporte e departamentos', () => {
    expect(CFG.escritorio).toBe('Silva & Souza')
    expect(Object.keys(CFG.departamentos)).toEqual(['Fiscal'])
  })

  test('JSON inválido ou incompleto cai no padrão', () => {
    expect(lerConfig('{')).toEqual(CONFIG_PADRAO)
    expect(lerConfig('{"raiz": "X:/C", "departamentos": {"A": {"pasta": "A", "dashboard": ""}}}').escritorio).toBe(CONFIG_PADRAO.escritorio)
  })

  test('monta as pastas do departamento', () => {
    const d = departamento(CFG, 'Fiscal')
    expect(d?.entrada).toBe('Z:/CLAUDE/Fiscal/aprendizados/entrada')
    expect(departamento(CFG, 'Outro')).toBeNull()
  })
})

describe('pedidos', () => {
  const d = departamento(CFG, 'Fiscal')!

  test('regras usam o nome do escritório e a regra de dados pessoais', () => {
    const r = regras(d, CFG)
    expect(r).toContain('Silva & Souza')
    expect(r).toContain('LGPD')
    expect(r).toContain('DASHBOARD.md')
  })

  test('primeiro acesso indica quem chamar', () => {
    expect(primeiroAcesso(d, CFG)).toContain('o Paulo da TI')
  })
})

describe('tipo de tarefa', () => {
  test('lê nome, assinatura e ações prontas', () => {
    const t = lerTipo('apuracao', 'Z:/CLAUDE/Fiscal/tipos-de-tarefa/apuracao.md', [
      'Nome: Apuração mensal',
      'Assinatura: entrada.xlsx; saida/',
      '## Para que serve',
      'Texto.',
      '## Ações prontas',
      '### Conferir entradas',
      'Confira as entradas do mês.',
      '### Vazio',
      '## Cuidados',
    ].join('\n'))
    expect(t.nome).toBe('Apuração mensal')
    expect(t.assinatura).toEqual(['entrada.xlsx', 'saida/'])
    expect(t.acoes).toEqual([{ titulo: 'Conferir entradas', texto: 'Confira as entradas do mês.' }])
  })
})
