// Canal WhatsApp pelo OpenWA (não oficial). Só conversa com telefones autorizados no painel.
import { existsSync, readFileSync } from 'node:fs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import * as banco from './banco.mjs';
import { ajustes, autorizado, contagem, entrar, normalizar, tipoAceito } from './contatos.mjs';

const BASE = process.env.OPENWA_URL || 'http://127.0.0.1:2785/api';
const WEBHOOK = `http://host.docker.internal:${Number(process.env.PORT) || 4310}/openwa`;
const SESSAO = 'atendimento';
const arquivo = new URL('./openwa/.env', import.meta.url);
const env = existsSync(arquivo)
  ? Object.fromEntries(readFileSync(arquivo, 'utf8').trim().split('\n').map((l) => l.split('='))) : {};

class ErroOpenWA extends Error { constructor(texto, codigo) { super(texto); this.codigo = codigo; } }
async function chamar(caminho, corpo, metodo = corpo ? 'POST' : 'GET') {
  let r;
  try {
    r = await fetch(`${BASE}/${caminho}`, {
      method: metodo, signal: AbortSignal.timeout(45_000),
      headers: { 'x-api-key': env.OPENWA_CHAVE || '', ...(corpo && { 'content-type': 'application/json' }) },
      body: corpo && JSON.stringify(corpo),
    });
  } catch { throw new ErroOpenWA('O OpenWA está desligado ou não respondeu.', 502); }
  const v = await r.json().catch(() => ({}));
  if (!r.ok) { console.error(`OpenWA ${metodo} ${caminho.split('/').at(-1)}: ${r.status}`, v.code || v.message || ''); throw new ErroOpenWA(`O OpenWA recusou o pedido (${r.status}).`, 502); }
  return v;
}
const sessao = async () => (await chamar('sessions')).find((s) => s.name === SESSAO);

export async function situacao({ comQr = false } = {}) {
  const base = { ...ajustes(), ...contagem() };
  try {
    const s = await sessao();
    const estado = s?.status || 'created';
    let qr = '';
    if (comQr && estado === 'qr_ready') qr = (await chamar(`sessions/${s.id}/qr`).catch(() => ({}))).qrCode || '';
    return { ...base, ligado: true, estado, telefone: s?.phone || '', qr };
  } catch (e) { return { ...base, ligado: false, estado: 'desligado', telefone: '', qr: '', erro: e.message }; }
}

export async function conectar() {
  const s = await sessao() || await chamar('sessions', { name: SESSAO });
  const ganchos = await chamar(`sessions/${s.id}/webhooks`);
  if (!ganchos.some((g) => g.url === WEBHOOK)) {
    await chamar(`sessions/${s.id}/webhooks`, { url: WEBHOOK, events: ['message.received', 'session.status'], secret: env.OPENWA_SEGREDO });
  }
  if (!['initializing', 'qr_ready', 'authenticating', 'ready'].includes(s.status)) await chamar(`sessions/${s.id}/start`, {});
}
export async function desconectar() {
  const s = await sessao();
  if (!s) return;
  await chamar(`sessions/${s.id}/${s.status === 'ready' ? 'logout' : 'stop'}`, {});
}

export async function enviar(contato, texto) {
  if (!autorizado(contato.slice(3))) throw new ErroOpenWA('Este telefone não está na lista de autorizados.', 409);
  const s = await sessao();
  if (s?.status !== 'ready') throw new ErroOpenWA('O WhatsApp não está conectado.', 409);
  await chamar(`sessions/${s.id}/messages/send-text`, { chatId: banco.ajuste(contato), text: texto, linkPreview: false });
}

// Prepara a conversa com um telefone da lista, sem enviar nada. Devolve o id da conversa.
export async function abrirConversa(telefone) {
  const tel = normalizar(telefone);
  if (!autorizado(tel)) throw new ErroOpenWA('Este telefone não está na lista de autorizados.', 409);
  const s = await sessao();
  if (s?.status !== 'ready') throw new ErroOpenWA('O WhatsApp não está conectado.', 409);
  const digitos = String(telefone).replace(/\D/g, '');
  const { whatsappId } = await chamar(`sessions/${s.id}/contacts/check/${digitos.length <= 11 ? `55${digitos}` : digitos}`);
  if (!whatsappId) throw new ErroOpenWA('Este telefone não tem WhatsApp.', 404);
  const contato = `wa-${tel}`;
  if (!banco.ajuste(contato)) banco.guardarAjuste(contato, whatsappId);
  return banco.conversaPorContato(contato)?.id
    ?? banco.criarConversa({ contato, nome: `Final ${tel.slice(-4)}`, perfil: ajustes().perfil });
}

export function assinaturaValida(bruto, assinatura) {
  if (!env.OPENWA_SEGREDO || typeof assinatura !== 'string') return false;
  const certa = Buffer.from(`sha256=${createHmac('sha256', env.OPENWA_SEGREDO).update(bruto).digest('hex')}`);
  const veio = Buffer.from(assinatura);
  return certa.length === veio.length && timingSafeEqual(certa, veio);
}

export async function tratar({ event, sessionId, data: m }) {
  if (event !== 'message.received' || !m?.id || !m.chatId) return;
  if (m.fromMe || m.isGroup || m.isStatusBroadcast || m.kind !== 'individual') return;
  if (!tipoAceito(m.type)) return;
  let telefone = m.senderPhone || (/^(\d+)@c\.us$/.exec(m.chatId)?.[1]);
  if (!telefone) telefone = (await chamar(`sessions/${sessionId}/contacts/${encodeURIComponent(m.chatId)}/phone`).catch(() => ({}))).phone;
  entrar({ canal: 'wa', telefone, endereco: m.chatId, nome: m.contact?.pushName || m.contact?.name, msg: m.id, tipo: m.type, corpo: m.body });
}
