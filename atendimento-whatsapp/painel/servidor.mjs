import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import * as banco from './banco.mjs';
import * as agente from './agente.mjs';
import * as canal from './canal.mjs';
import * as contatos from './contatos.mjs';
import * as meta from './meta.mjs';
import * as openwa from './openwa.mjs';
import { CENARIOS } from './cenarios.mjs';

const PORTA = Number(process.env.PORT) || 4310;
const HOSTS = [`localhost:${PORTA}`, `127.0.0.1:${PORTA}`];
const TEXTOS = ['voz', 'conhecimento', 'atendimento', 'sdr', 'instrucoes'];
const ARQUIVOS = {
  '/': ['index.html', 'text/html'], '/painel.css': ['painel.css', 'text/css'],
  '/painel.js': ['painel.js', 'text/javascript'], '/simbolo.svg': ['simbolo.svg', 'image/svg+xml'],
};

const ouvintes = new Set();
const avisarPaginas = (id) => ouvintes.forEach((r) => r.write(`data: ${id}\n\n`));
agente.aoMudar(avisarPaginas);
meta.aoMudar(avisarPaginas);
if (meta.configurado) meta.ligar(PORTA + 1);

class Pedido extends Error { constructor(codigo, texto) { super(texto); this.codigo = codigo; } }
const exigir = (ok, texto, codigo = 400) => { if (!ok) throw new Pedido(codigo, texto); };
const textoDe = (v, max = 4000) => {
  exigir(typeof v === 'string' && v.trim() && v.length <= max, `Escreva um texto de até ${max} caracteres.`);
  return v.trim();
};
async function corpo(req) {
  exigir(req.headers['content-type']?.startsWith('application/json'), 'Envie JSON.', 415);
  let s = '';
  for await (const p of req) { s += p; exigir(s.length < 100_000, 'Texto grande demais.', 413); }
  try { return JSON.parse(s) || {}; } catch { throw new Pedido(400, 'JSON inválido.'); }
}
const conversaDe = (id) => { const c = banco.conversa(Number(id)); exigir(c, 'Conversa não encontrada.', 404); return c; };
const novaSimulada = (nome, perfil) => {
  exigir(['atendimento', 'sdr'].includes(perfil), 'Função inválida.');
  return banco.criarConversa({ contato: `sim-${Date.now()}`, nome: textoDe(nome, 60), perfil });
};

const ACOES = {
  cliente: (c, b) => {
    exigir(canal.simulada(c), 'Esta conversa é do WhatsApp. Escreva como equipe.');
    canal.simularCliente(c.id, textoDe(b.texto));
  },
  equipe: (c, b) => agente.responderComoPessoa(c.id, textoDe(b.texto)),
  assumir: (c) => agente.assumir(c.id),
  devolver: (c) => agente.devolver(c.id),
  encerrar: (c) => agente.encerrar(c.id),
  instrucao: (c, b) => {
    exigir(typeof b.texto === 'string' && b.texto.length <= 2000, 'Use até 2000 caracteres.');
    banco.mudarConversa(c.id, { instrucao: b.texto.trim() });
  },
};

const WHATSAPP = {
  conectar: () => openwa.conectar(),
  desconectar: () => openwa.desconectar(),
  iniciar: async (b) => {
    const texto = textoDe(b.texto), id = await openwa.abrirConversa(textoDe(b.telefone, 30));
    await agente.iniciar(id, texto);
    return { id };
  },
  ajustes: (b) => {
    exigir(['atendimento', 'sdr'].includes(b.perfil), 'Função inválida.');
    exigir(Array.isArray(b.autorizados) && b.autorizados.length <= 50, 'Use até 50 telefones.');
    const autorizados = b.autorizados.map((t) => String(t).trim()).filter(Boolean);
    for (const t of autorizados) exigir(/^\d{12,15}$/.test(contatos.normalizar(t)), `Telefone inválido: ${t.slice(0, 30)}. Use DDD e número.`);
    contatos.guardarAjustes({ autorizados, perfil: b.perfil });
  },
};

async function api(req, partes) {
  const [recurso, id, acao] = partes;
  if (req.method === 'GET') {
    if (recurso === 'conversas' && !id) return banco.conversas().map((c) => ({ ...c, pensando: agente.pensando(c.id), simulada: canal.simulada(c) }));
    if (recurso === 'conversas') { const c = conversaDe(id); return { ...c, pensando: agente.pensando(c.id), simulada: canal.simulada(c), eventos: banco.eventos(c.id) }; }
    if (recurso === 'whatsapp') return { ...(await openwa.situacao({ comQr: id === 'qr' })), oficial: meta.configurado };
    if (recurso === 'textos') return Object.fromEntries(TEXTOS.map((t) => [t, agente.ler(t)]));
    if (recurso === 'cenarios') return CENARIOS.map(({ nome, perfil, titulo }) => ({ nome, perfil, titulo }));
  }
  if (req.method === 'POST') {
    const b = await corpo(req);
    if (recurso === 'simular') {
      if (b.cenario !== undefined) {
        const s = CENARIOS[b.cenario]; exigir(s, 'Cenário inválido.');
        const nova = novaSimulada(s.nome, s.perfil);
        canal.iniciarRoteiro(nova, s.falas);
        return { id: nova };
      }
      const texto = textoDe(b.texto), nova = novaSimulada(b.nome, b.perfil);
      canal.simularCliente(nova, texto);
      return { id: nova };
    }
    if (recurso === 'conversas' && Object.hasOwn(ACOES, acao)) { await ACOES[acao](conversaDe(id), b); return { ok: true }; }
    if (recurso === 'whatsapp' && Object.hasOwn(WHATSAPP, id)) return { ok: true, ...(await WHATSAPP[id](b)) };
    if (recurso === 'aprovacoes') { exigir(agente.decidir(Number(id), b.aprovado === true), 'Esse pedido já foi decidido.', 409); return { ok: true }; }
    if (recurso === 'textos' && TEXTOS.includes(id)) {
      exigir(typeof b.texto === 'string' && b.texto.length <= 30_000, 'Texto grande demais.');
      exigir(b.texto.trim() || id === 'instrucoes', 'Este texto não pode ficar vazio.');
      await writeFile(new URL(`./textos/${id}.md`, import.meta.url), b.texto.trim() + '\n');
      return { ok: true };
    }
  }
  throw new Pedido(404, 'Não encontrado.');
}

http.createServer(async (req, res) => {
  const json = (codigo, v) => { res.writeHead(codigo, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(v)); };
  try {
    // Entrega do OpenWA: vem do Docker, por isso vale a assinatura e não o Host.
    if (req.url === '/openwa' && req.method === 'POST') {
      const partes = []; let tamanho = 0;
      for await (const p of req) { partes.push(p); tamanho += p.length; exigir(tamanho < 2_000_000, 'Grande demais.', 413); }
      const bruto = Buffer.concat(partes);
      exigir(openwa.assinaturaValida(bruto, req.headers['x-openwa-signature']), 'Assinatura inválida.', 401);
      const entrega = JSON.parse(bruto);
      await openwa.tratar(entrega);
      if (entrega.event === 'session.status') ouvintes.forEach((r) => r.write('data: whatsapp\n\n'));
      return json(200, { ok: true });
    }
    // Só aceita páginas deste computador: impede que outro site aberto no navegador use o painel.
    exigir(HOSTS.includes(req.headers.host), 'Host não permitido.', 403);
    const origem = req.headers.origin;
    exigir(!origem || HOSTS.some((h) => origem === `http://${h}`), 'Origem não permitida.', 403);
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/api/ao-vivo') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write(': ok\n\n'); ouvintes.add(res); req.on('close', () => ouvintes.delete(res));
      return;
    }
    if (pathname.startsWith('/api/')) return json(200, await api(req, pathname.slice(5).split('/')));
    exigir(ARQUIVOS[pathname], 'Não encontrado.', 404);
    const [arquivo, tipo] = ARQUIVOS[pathname];
    const conteudo = await readFile(new URL(`./publico/${arquivo}`, import.meta.url));
    res.writeHead(200, { 'content-type': `${tipo}; charset=utf-8`, 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'" });
    res.end(conteudo);
  } catch (e) {
    if (!(e instanceof Pedido)) console.error(e);
    json(e.codigo || 500, { erro: e.codigo ? e.message : 'Erro no servidor.' });
  }
}).listen(PORTA, '127.0.0.1', () => console.log(`Painel em http://localhost:${PORTA}`));
