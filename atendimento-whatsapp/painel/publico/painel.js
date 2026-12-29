const $ = (id) => document.getElementById(id);
function el(marca, props = {}, ...filhos) {
  const n = Object.assign(document.createElement(marca), props);
  n.append(...filhos);
  return n;
}
let avisoTempo;
function avisar(texto) {
  $('aviso').textContent = texto;
  clearTimeout(avisoTempo);
  avisoTempo = setTimeout(() => { $('aviso').textContent = ''; }, 4000);
}
async function api(caminho, corpo) {
  const r = await fetch(`/api/${caminho}`, corpo && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  const v = await r.json();
  if (!r.ok) throw new Error(v.erro);
  return v;
}
// Executa uma ação e mostra o erro para a pessoa, se houver.
const tentar = async (fn) => {
  try { return await fn(); } catch (e) { avisar(e instanceof TypeError ? 'Sem conexão com o servidor.' : e.message); }
};

const ESTADOS = { ia: 'IA', aguardando: 'Espera você', pessoa: 'Com a equipe', encerrada: 'Encerrada' };
const PERFIS = { atendimento: 'Atendimento', sdr: 'SDR' };
const DADOS = { nome: 'Nome', empresa: 'Empresa', necessidade: 'Necessidade', quantidade: 'Quantidade', prazo: 'Prazo', email: 'E-mail', reuniao: 'Reunião', numero: 'Pedido', motivo: 'Motivo' };
const FERRAMENTAS = {
  consultar_pedido: 'Consultou o pedido', consultar_produto: 'Consultou produtos', solicitar_cancelamento: 'Cancelamento',
  registrar_qualificacao: 'Gravou os dados do contato', consultar_agenda: 'Consultou a agenda', agendar_reuniao: 'Agendou a reunião',
};
const espera = (c) => c.estado === 'aguardando' || c.pendentes > 0;

let todas = [], filtro = 'todas', aberta = null, assinatura = '';

function desenharLista() {
  const conta = todas.filter(espera).length;
  $('conta-equipe').hidden = !conta;
  $('conta-equipe').textContent = conta;
  document.title = conta ? `(${conta}) Atendimento com IA` : 'Atendimento com IA';
  const visiveis = todas.filter((c) => filtro === 'equipe' ? espera(c) : (c.estado === 'encerrada') === (filtro === 'encerradas') || filtro === 'todas');
  const foco = document.activeElement?.dataset?.id;
  $('lista').replaceChildren(...visiveis.map((c) => {
    const b = el('button', { type: 'button' },
      el('strong', { textContent: c.nome }),
      el('span', { className: `selo${espera(c) ? ' urgente' : ''}`, textContent: c.pensando ? 'IA escrevendo' : espera(c) ? 'Espera você' : ESTADOS[c.estado] }),
      el('span', { className: 'previa', textContent: `${PERFIS[c.perfil]}: ${c.ultima || ''}` }));
    b.dataset.id = c.id;
    if (c.id === aberta) b.setAttribute('aria-current', 'true');
    b.onclick = () => abrir(c.id);
    return el('li', {}, b);
  }));
  if (!visiveis.length) $('lista').append(el('li', { className: 'nada', textContent: filtro === 'equipe' ? 'Nenhuma conversa espera você.' : 'Nenhuma conversa aqui.' }));
  if (foco) $('lista').querySelector(`[data-id="${foco}"]`)?.focus();
}

const QUEM = { cliente: 'Cliente', ia: 'IA', pessoa: 'Equipe' };
function linhaEvento(e) {
  if (e.tipo === 'sistema') return el('li', { className: 'sistema', textContent: e.texto });
  if (e.tipo !== 'ferramenta') return el('li', { className: `balao ${e.tipo}` }, el('small', { textContent: QUEM[e.tipo] }), e.texto);
  const nome = FERRAMENTAS[e.texto] || e.texto;
  if (e.dados.estado === 'pendente') {
    const decidir = (aprovado) => tentar(() => api(`aprovacoes/${e.id}`, { aprovado }));
    return el('li', { className: 'aprovar' },
      el('strong', { textContent: `${nome}: precisa da sua aprovação` }),
      el('span', { textContent: Object.entries(e.dados.entrada).map(([k, v]) => `${DADOS[k] || k}: ${v}`).join('\n') }),
      el('div', { className: 'acoes' },
        el('button', { type: 'button', className: 'principal', textContent: 'Aprovar', onclick: () => decidir(true) }),
        el('button', { type: 'button', textContent: 'Recusar', onclick: () => decidir(false) })));
  }
  const fim = { erro: ' (não concluído)', recusada: ' (recusado pela equipe)' }[e.dados.estado] || '';
  return el('li', { className: 'ferramenta' }, el('details', {},
    el('summary', { textContent: nome + fim }),
    el('pre', { textContent: `Enviou: ${JSON.stringify(e.dados.entrada, null, 1)}\nRecebeu: ${JSON.stringify(e.dados.saida, null, 1)}` })));
}

let instrucaoSalva = '';
function desenharConversa(c, trocou) {
  $('sem-conversa').hidden = true; $('com-conversa').hidden = false; $('detalhes').hidden = false;
  $('c-nome').textContent = c.nome;
  $('c-estado').textContent = `${PERFIS[c.perfil]}. ${ESTADOS[c.estado]}${c.motivo ? `: ${c.motivo}` : ''}`;
  $('assumir').hidden = c.estado === 'pessoa';
  $('devolver').hidden = c.estado === 'ia';
  $('encerrar').hidden = c.estado === 'encerrada';
  $('quem').hidden = !c.simulada;
  if (trocou) { document.querySelector(`[name=quem][value=${c.simulada ? 'cliente' : 'equipe'}]`).checked = true; ajudaEscrever(); }

  const nova = JSON.stringify([c.id, c.pensando, c.eventos.map((e) => [e.id, e.dados.estado])]);
  if (nova !== assinatura) {
    const m = $('mensagens'), noFim = m.scrollHeight - m.scrollTop - m.clientHeight < 80;
    m.replaceChildren(...c.eventos.map(linhaEvento));
    if (c.pensando) m.append(el('li', { className: 'sistema', textContent: 'A IA está escrevendo...' }));
    if (trocou || noFim) m.scrollTop = m.scrollHeight;
    assinatura = nova;
  }
  // Não apaga o que a pessoa está digitando.
  if (trocou || $('instrucao').value === instrucaoSalva) $('instrucao').value = c.instrucao;
  instrucaoSalva = c.instrucao;
  const dados = Object.entries(c.dados);
  $('bloco-dados').hidden = !dados.length;
  $('dados').replaceChildren(...dados.map(([k, v]) => el('div', {}, el('dt', { textContent: DADOS[k] || k }), el('dd', { textContent: v }))));
  $('custo').textContent = `US$ ${c.custo.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
}

async function carregarConversa(trocou = false) {
  const id = aberta;
  const c = await api(`conversas/${id}`);
  if (id === aberta) desenharConversa(c, trocou);
}
async function atualizar() {
  todas = await api('conversas');
  desenharLista();
  if (aberta) await carregarConversa();
  await carregarWhatsapp();
}
async function abrir(id) {
  aberta = id;
  $('texto').value = '';
  document.body.dataset.tela = 'conversa';
  await tentar(async () => { await carregarConversa(true); todas = await api('conversas'); });
  desenharLista();
  $('c-nome').focus({ preventScroll: true });
}

function ajudaEscrever() {
  const equipe = document.querySelector('[name=quem]:checked').value === 'equipe';
  $('ajuda-escrever').textContent = equipe ? 'Ao enviar, você assume a conversa e a IA para.' : 'Simula uma mensagem que o cliente mandaria pelo WhatsApp.';
}
document.querySelectorAll('[name=quem]').forEach((r) => { r.onchange = ajudaEscrever; });
ajudaEscrever();

$('escrever').onsubmit = (ev) => {
  ev.preventDefault();
  const quem = document.querySelector('[name=quem]:checked').value, texto = $('texto').value;
  tentar(async () => { await api(`conversas/${aberta}/${quem}`, { texto }); $('texto').value = ''; });
};
$('texto').onkeydown = (ev) => {
  if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); $('escrever').requestSubmit(); }
};
for (const acao of ['assumir', 'devolver', 'encerrar']) $(acao).onclick = () => tentar(() => api(`conversas/${aberta}/${acao}`, {}));
$('form-instrucao').onsubmit = (ev) => {
  ev.preventDefault();
  tentar(async () => {
    const texto = $('instrucao').value.trim();
    await api(`conversas/${aberta}/instrucao`, { texto });
    $('instrucao').value = instrucaoSalva = texto;
    avisar('Instrução salva. Vale a partir da próxima resposta.');
  });
};
$('voltar').onclick = () => { document.body.dataset.tela = 'lista'; $('lista').querySelector('[aria-current]')?.focus(); };
document.querySelectorAll('[data-filtro]').forEach((b) => {
  b.onclick = () => {
    filtro = b.dataset.filtro;
    document.querySelectorAll('[data-filtro]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    desenharLista();
  };
});

const TEXTOS = {
  instrucoes: ['Instruções da equipe', 'Avisos do momento. Exemplo: "Hoje não há entrega em Porto Alegre."'],
  voz: ['Voz da marca', 'Como a IA fala: tom, tamanho e exemplos.'],
  conhecimento: ['Fatos aprovados', 'O que a IA pode afirmar sobre a empresa.'],
  atendimento: ['Função: Atendimento', 'O que a IA faz quando atende clientes.'],
  sdr: ['Função: SDR', 'Como a IA qualifica contatos e agenda reuniões.'],
};
async function abrirAjustes() {
  if ($('textos').childElementCount) return;
  const valores = await api('textos');
  $('textos').replaceChildren(...Object.entries(TEXTOS).map(([nome, [titulo, ajuda]]) => {
    const campo = el('textarea', { id: `t-${nome}`, rows: nome === 'instrucoes' ? 4 : 11, value: valores[nome] });
    const f = el('form', {}, el('label', { htmlFor: campo.id, textContent: titulo }), el('p', { className: 'ajuda', textContent: ajuda }), campo, el('button', { type: 'submit', textContent: 'Salvar' }));
    f.onsubmit = (ev) => { ev.preventDefault(); tentar(async () => { await api(`textos/${nome}`, { texto: campo.value }); avisar(`${titulo}: salvo.`); }); };
    return f;
  }));
}
document.querySelectorAll('[data-secao]').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('[data-secao]').forEach((x) => { x.toggleAttribute('aria-current', x === b); if (x === b) x.setAttribute('aria-current', 'page'); });
    $('conversas').hidden = b.dataset.secao !== 'conversas';
    $('ajustes').hidden = b.dataset.secao !== 'ajustes';
    $('whatsapp').hidden = b.dataset.secao !== 'whatsapp';
    if (b.dataset.secao === 'whatsapp') tentar(() => carregarWhatsapp(true));
    if (b.dataset.secao === 'ajustes') tentar(abrirAjustes);
  };
});

const WA = {
  desligado: 'O OpenWA está desligado. Abra o Docker e ligue o OpenWA.', created: 'Nenhum número conectado.', initializing: 'Preparando o QR Code...',
  qr_ready: 'Leia o código com o celular.', authenticating: 'Código lido. Conectando...', disconnected: 'Nenhum número conectado.',
  action_required: 'O WhatsApp pede uma ação no celular.', failed: 'A conexão falhou. Tente de novo.',
};
let waTempo;
async function carregarWhatsapp(preencher = false) {
  const visivel = !$('whatsapp').hidden;
  const w = await api(visivel ? 'whatsapp/qr' : 'whatsapp');
  const pronto = w.estado === 'ready', andando = ['initializing', 'qr_ready', 'authenticating'].includes(w.estado);
  $('canal').textContent = pronto ? `WhatsApp conectado: final ${w.telefone.slice(-4)}` : w.oficial ? 'API oficial configurada' : 'Nenhum número conectado';
  $('wa-oficial').hidden = !w.oficial;
  const texto = pronto ? `Conectado ao número com final ${w.telefone.slice(-4)}.` : WA[w.estado] || w.estado;
  if ($('wa-estado').textContent !== texto) $('wa-estado').textContent = texto;
  $('wa-qr').hidden = $('wa-passos').hidden = !w.qr;
  if (w.qr && $('wa-qr').src !== w.qr) $('wa-qr').src = w.qr;
  $('wa-conectar').hidden = pronto || andando || !w.ligado;
  $('wa-desconectar').hidden = !(pronto || andando);
  $('wa-desconectar').textContent = pronto ? 'Desconectar' : 'Cancelar';
  $('wa-ignoradas').textContent = w.ignoradas ? `Mensagens ignoradas desde que o painel abriu: ${w.ignoradas}.${w.ultimaIgnorada ? ` A última veio de um telefone com final ${w.ultimaIgnorada}.` : ''}` : '';
  $('form-iniciar').hidden = !pronto || !w.autorizados.length;
  if ([...$('wi-telefone').options].map((o) => o.value).join() !== w.autorizados.join()) {
    $('wi-telefone').replaceChildren(...w.autorizados.map((t) => el('option', { value: t, textContent: t })));
  }
  if (preencher) { $('wa-autorizados').value = w.autorizados.join('\n'); $('wa-perfil').value = w.perfil; }
  clearTimeout(waTempo);
  if (visivel) waTempo = setTimeout(() => tentar(carregarWhatsapp), andando ? 2000 : 6000);
}
$('wa-conectar').onclick = () => tentar(async () => {
  $('wa-conectar').disabled = true;
  try { $('wa-estado').textContent = WA.initializing; await api('whatsapp/conectar', {}); await carregarWhatsapp(); } finally { $('wa-conectar').disabled = false; }
});
$('wa-desconectar').onclick = () => tentar(async () => { await api('whatsapp/desconectar', {}); await carregarWhatsapp(); });
$('form-iniciar').onsubmit = (ev) => {
  ev.preventDefault();
  const botao = ev.target.querySelector('button');
  if (botao.disabled) return;
  tentar(async () => {
    botao.disabled = true;
    try {
      const { id } = await api('whatsapp/iniciar', { telefone: $('wi-telefone').value, texto: $('wi-texto').value });
      $('wi-texto').value = ''; mostrarConversas(); await abrir(id);
    } finally { botao.disabled = false; }
  });
};
$('form-wa').onsubmit = (ev) => {
  ev.preventDefault();
  tentar(async () => {
    await api('whatsapp/ajustes', { autorizados: $('wa-autorizados').value.split('\n'), perfil: $('wa-perfil').value });
    await carregarWhatsapp();
    avisar('Telefones e função salvos.');
  });
};

function mostrarConversas() { document.querySelector('[data-secao=conversas]').click(); }
async function criar(corpo) {
  await tentar(async () => {
    const { id } = await api('simular', corpo);
    $('nova').close(); $('form-nova').reset(); mostrarConversas();
    await abrir(id);
  });
}
$('abrir-nova').onclick = () => $('nova').showModal();
$('fechar-nova').onclick = () => $('nova').close();
$('form-nova').onsubmit = (ev) => { ev.preventDefault(); criar(Object.fromEntries(new FormData(ev.target))); };
tentar(async () => {
  const cenarios = await api('cenarios');
  $('cenarios').replaceChildren(...cenarios.map((c, i) => el('li', {}, el('button', { type: 'button', textContent: c.titulo, onclick: () => criar({ cenario: i }) }))));
});

// Junta avisos seguidos em uma só atualização.
let marcado;
const aoVivo = new EventSource('/api/ao-vivo');
aoVivo.onopen = aoVivo.onmessage = () => { clearTimeout(marcado); marcado = setTimeout(() => tentar(atualizar), 80); };
