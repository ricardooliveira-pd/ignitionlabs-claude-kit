// Ferramentas do agente. Os dados são FICTÍCIOS: troque cada `executar` pela conexão real do cliente.
const PEDIDOS = {
  1042: { email: 'ana@exemplo.com', status: 'em transporte', previsao: '2 dias úteis', itens: 'Caixa organizadora 20 L (2)' },
  1043: { email: 'bruno@exemplo.com', status: 'em separação', previsao: '5 dias úteis', itens: 'Prateleira modular (1)' },
};
const PRODUTOS = [
  { nome: 'Caixa organizadora 20 L', preco: 'R$ 49,90', estoque: 34 },
  { nome: 'Prateleira modular', preco: 'R$ 189,00', estoque: 0 },
  { nome: 'Cesto de fibra', preco: 'R$ 79,90', estoque: 12 },
];
const HORARIOS = { A: 'terça-feira, 10h', B: 'quarta-feira, 15h', C: 'quinta-feira, 9h' };
const ocupados = new Set();

// A conferência de identidade fica no código, não na instrução da IA.
function pedidoDoCliente({ numero, email }) {
  const p = PEDIDOS[String(numero || '').replace(/\D/g, '')];
  if (!p || p.email !== String(email || '').trim().toLowerCase())
    return null;
  return p;
}
const NAO_CONFERE = { erro: 'Número do pedido e e-mail não conferem. Não diga qual dos dois está errado.' };

export const FERRAMENTAS = {
  consultar_pedido: {
    perfis: ['atendimento'], campos: ['numero', 'email'],
    descricao: 'Consulta a situação de um pedido. Exige o número do pedido e o e-mail da compra.',
    executar: (e) => {
      const p = pedidoDoCliente(e);
      return p ? { status: p.status, previsao: p.previsao, itens: p.itens } : NAO_CONFERE;
    },
  },
  consultar_produto: {
    perfis: ['atendimento', 'sdr'], campos: ['busca'],
    descricao: 'Procura produtos pelo nome e devolve preço e estoque. Busca vazia lista todos.',
    executar: ({ busca = '' }) => {
      const palavras = busca.toLowerCase().split(/\s+/).filter((p) => p.length > 2).map((p) => p.replace(/s$/, ''));
      const achados = PRODUTOS.filter((p) => palavras.every((t) => p.nome.toLowerCase().includes(t)));
      return achados.length ? { produtos: achados } : { produtos: [], aviso: 'Nenhum produto com esse nome.' };
    },
  },
  solicitar_cancelamento: {
    perfis: ['atendimento'], campos: ['numero', 'email', 'motivo'], aprovacao: true, rotulo: 'cancelamento do pedido',
    descricao: 'Pede o cancelamento de um pedido. Uma pessoa da equipe aprova ou recusa. Exige número do pedido e e-mail.',
    validar: (e) => (pedidoDoCliente(e) ? null : NAO_CONFERE),
    executar: () => ({ resultado: 'Pedido cancelado (simulação).' }),
  },
  registrar_qualificacao: {
    perfis: ['sdr'], campos: ['nome', 'empresa', 'necessidade', 'quantidade', 'prazo'],
    descricao: 'Grava as respostas do contato. Use a cada resposta nova; envie só os campos que o contato informou.',
    executar: (e, ctx) => { ctx.guardar(e); return { gravado: Object.keys(e) }; },
  },
  consultar_agenda: {
    perfis: ['sdr'], campos: [],
    descricao: 'Lista os horários livres para reunião.',
    executar: () => ({ horarios: Object.entries(HORARIOS).filter(([k]) => !ocupados.has(k)).map(([codigo, quando]) => ({ codigo, quando })) }),
  },
  agendar_reuniao: {
    perfis: ['sdr'], campos: ['horario', 'nome', 'email'],
    descricao: 'Agenda a reunião. "horario" é o código devolvido por consultar_agenda. Exige nome e e-mail.',
    executar: ({ horario, nome, email }, ctx) => {
      if (!HORARIOS[horario] || ocupados.has(horario)) return { erro: 'Horário indisponível. Consulte a agenda de novo.' };
      if (!nome || !/^\S+@\S+\.\S+$/.test(email || '')) return { erro: 'Falta nome ou e-mail válido.' };
      ocupados.add(horario);
      ctx.guardar({ nome, email, reuniao: HORARIOS[horario] });
      return { agendada: HORARIOS[horario] };
    },
  },
};
export const doPerfil = (perfil) => Object.entries(FERRAMENTAS).filter(([, f]) => f.perfis.includes(perfil));
