// Os pedidos que os botões do painel mandam ao Claude, e as regras que ele lê em toda conversa.

import type { Departamento, TipoDeTarefa } from '../types'
import { windows } from './tipos'
import type { ConfigEquipe } from './tipos'

const w = windows

export function regras(d: Departamento, cfg: ConfigEquipe): string {
  const raiz = cfg.raiz
  return [
    `Você está no Claude Code de um colaborador de ${cfg.escritorio}, departamento ${d.nome}.`,
    `O trabalho fica em pastas sem padrão único: nunca reorganize, renomeie ou mova pastas e arquivos de trabalho sem pedido explícito.`,
    `Base de conhecimento do departamento: ${w(d.pasta)}. Tipos de tarefa (cada um com fontes, cuidados e ações prontas): ${w(d.tipos)}. Aprendizados aprovados: ${w(d.aprovados)}. Antes de uma tarefa conhecida, leia o arquivo do tipo e os aprendizados que tratem dela.`,
    `Aprendizados novos são só propostos: grave um arquivo novo em ${w(d.entrada)} depois que a pessoa confirmar o texto. Nunca edite ${w(d.aprovados)} nem os arquivos de ${w(d.tipos)} sem pedido explícito.`,
    `LGPD: nomes de funcionários dos clientes, CPF, salários e dados de folha ficam nas pastas de trabalho. Nunca os copie para aprendizados, feedback, painel ou dashboard.`,
    d.dashboard
      ? `Dashboard de tarefas do departamento: ${d.dashboard} (coleção "tarefas"; leia e grave com a ferramenta ArtifactData, sempre mostrando a mudança antes).`
      : `O dashboard de tarefas do departamento ainda não foi instalado (guia em ${w(raiz)}\\_plugin\\DASHBOARD.md).`,
    `Fale em português, com frases curtas e sem jargão técnico: quem usa não é programador. Antes de qualquer ação que mude arquivos, diga o que vai fazer.`,
  ].join('\n')
}

export function primeiroAcesso(d: Departamento, cfg: ConfigEquipe): string {
  const raiz = cfg.raiz
  return [
    `Este é meu primeiro acesso ao Claude Code de ${cfg.escritorio} (departamento ${d.nome}). Me guie passo a passo, uma etapa por vez, esperando eu confirmar antes de seguir:`,
    `1. Confira se a pasta ${w(d.pasta)} está acessível. Se não estiver, me diga para chamar ${cfg.suporte}; não tente mapear a rede nem pedir senha.`,
    `2. Explique em poucas linhas como trabalhar: abrir o Claude Code na pasta da tarefa, usar o painel ao lado, pedir em português comum, conferir o resultado antes de enviar ao cliente.`,
    `3. Mostre quais tipos de tarefa já têm painel em ${w(d.tipos)}.`,
    `4. Explique como registrar um aprendizado e como mandar feedback pelo painel.`,
    d.dashboard ? `5. Explique como abrir o dashboard de tarefas do departamento: ${d.dashboard}` : `5. Diga que o dashboard de tarefas será instalado pelo guia ${w(raiz)}\\_plugin\\DASHBOARD.md.`,
    `Seja breve e use linguagem simples.`,
  ].join('\n')
}

export function comecarTipo(t: TipoDeTarefa, d: Departamento, pasta: string): string {
  return [
    `Vou trabalhar numa tarefa do tipo "${t.nome}" nesta pasta (${w(pasta)}). Leia ${w(t.arquivo)} e siga o que ele diz.`,
    `Antes de começar, sem alterar nenhum arquivo:`,
    `1. Confira se as fontes esperadas estão nesta pasta e diga o que falta.`,
    `2. Diga onde o trabalho parou, pelos arquivos mais recentes.`,
    `3. Liste as pendências e os cuidados.`,
    `4. Leia em ${w(d.aprovados)} os aprendizados que tratem deste tipo de tarefa e diga o que vale para agora.`,
    `Responda em tópicos curtos e termine perguntando por onde quero começar.`,
  ].join('\n')
}

export function tarefaNova(descricao: string, d: Departamento, pasta: string): string {
  return [
    `Vou fazer uma tarefa que ainda não tem painel: ${descricao}`,
    `Pasta atual: ${w(pasta)}.`,
    `1. Procure em ${w(d.tipos)} e em ${w(d.aprovados)} algo parecido e diga o que serve.`,
    `2. Pergunte o que precisar saber: cliente, prazo, arquivos de origem, modelo de entrega.`,
    `3. Proponha um plano curto antes de fazer qualquer coisa.`,
    `Quando terminarmos, ofereça criar o painel deste tipo de tarefa.`,
  ].join('\n')
}

export function conferirPasta(pasta: string, tipo: TipoDeTarefa | null): string {
  return [
    `Confira se a pasta atual (${w(pasta)}) é a pasta certa ${tipo ? `para uma tarefa do tipo "${tipo.nome}" (leia ${w(tipo.arquivo)} para saber o que deve existir nela)` : 'para a tarefa que vou fazer'}.`,
    `Liste o que tem nela sem descer mais de 2 níveis de subpastas. Se parecer errada, procure nas subpastas e sugira o caminho certo. Não mude nada.`,
  ].join('\n')
}

export function registrarAprendizado(d: Departamento): string {
  return [
    `Quero registrar um aprendizado desta tarefa.`,
    `Proponha de 1 a 3 aprendizados curtos a partir do que fizemos nesta conversa: regras do cliente, cuidados, atalhos, erros que evitamos. Nada de dado pessoal (nomes de funcionários, CPF, salários).`,
    `Mostre o texto. Depois que eu confirmar, grave um arquivo novo em ${w(d.entrada)} com o nome "AAAA-MM-DD assunto curto - meu nome.md", contendo: tipo de tarefa, cliente (se for regra de um cliente), o aprendizado e por que importa.`,
    `Se não souber meu nome, pergunte. Nunca edite ${w(d.aprovados)}.`,
  ].join('\n')
}

export function criarPainel(d: Departamento): string {
  return [
    `Crie o painel deste tipo de tarefa a partir do que fizemos nesta conversa. Se o nome do tipo não estiver claro, pergunte.`,
    `Escreva um arquivo em ${w(d.tipos)}\\<nome-curto-sem-acento>.md exatamente neste formato:`,
    '',
    'Nome: <nome do tipo de tarefa>',
    'Assinatura: <arquivos que sempre existem na pasta desse trabalho, separados por ";" (deixe em branco se não houver)>',
    '',
    '## Para que serve',
    '<uma ou duas frases>',
    '## Fontes esperadas',
    '<lista: caminho, para que serve, cuidado>',
    '## Onde o trabalho parou',
    '<como descobrir pelos arquivos da pasta>',
    '## Ações prontas',
    '### <título curto do pedido>',
    '<o pedido completo, como o colaborador escreveria ao Claude>',
    '(de 3 a 6 ações)',
    '## Pendências',
    '<o que costuma faltar e quem responde>',
    '## Cuidados',
    '<lista curta, com a fonte de cada regra>',
    '',
    `Sem nenhum dado pessoal. Mostre o arquivo antes de gravar. Depois de gravar, me peça para clicar em "Recarregar" no painel.`,
  ].join('\n')
}

export function atualizarDashboard(d: Departamento, raiz: string): string {
  if (!d.dashboard) {
    return `O dashboard de tarefas do departamento ainda não foi instalado. Leia ${w(raiz)}\\_plugin\\DASHBOARD.md e me diga, em poucas linhas, quem deve instalar e como.`
  }
  return [
    `Atualize o dashboard de tarefas do departamento (${d.dashboard}) com a tarefa desta conversa.`,
    `Use a ferramenta ArtifactData na coleção "tarefas". Procure a tarefa pelo cliente e pelo título; se não existir, pergunte se devo criar.`,
    `Pergunte a nova situação se eu não tiver dito: Não iniciada, Em andamento, Aguardando envio (falta responder o cliente), Bloqueada (com o motivo) ou Concluída.`,
    `Mostre exatamente o que vai mudar e só grave depois que eu confirmar.`,
  ].join('\n')
}

export function gravarFeedback(d: Departamento, texto: string): string {
  return [
    `Grave este feedback sobre o painel num arquivo novo em ${w(d.feedback)}, com o nome "AAAA-MM-DD - meu nome.md", sem mudar o texto:`,
    '',
    texto,
    '',
    `Se não souber meu nome, pergunte. Depois confirme em uma linha.`,
  ].join('\n')
}

export function atualizarPainel(raiz: string): string {
  return `Atualize o painel da equipe nesta máquina seguindo a seção "Atualizar" de ${w(raiz)}\\_plugin\\INSTALAR.md. Me diga o que mudou e, no fim, lembre que o painel novo vale a partir da próxima conversa.`
}
