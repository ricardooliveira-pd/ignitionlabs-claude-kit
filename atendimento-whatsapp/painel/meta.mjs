// Canal WhatsApp pela API oficial da Meta (Cloud API).
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import * as banco from './banco.mjs';
import { autorizado, entrar, normalizar } from './contatos.mjs';

const arquivo = new URL('./oficial/.env', import.meta.url);
const lido = existsSync(arquivo) ? Object.fromEntries(readFileSync(arquivo, 'utf8').split('\n')
  .filter((l) => /^META_\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : {};
const cfg = (nome) => process.env[nome] ?? lido[nome] ?? '';
const TOKEN = cfg('META_TOKEN'), NUMERO = cfg('META_NUMERO_ID'), SEGREDO = cfg('META_APP_SECRET'), VERIFICAR = cfg('META_VERIFICAR');
const BASE = process.env.META_URL || `https://graph.facebook.com/${cfg('META_VERSAO') || 'v27.0'}`;
export const configurado = !!(TOKEN && NUMERO && SEGREDO && VERIFICAR);
const JANELA_MS = 24 * 60 * 60 * 1000;

async function chamar(caminho, corpo) {
  let r;
  try {
    r = await fetch(`${BASE}/${caminho}`, { method: corpo ? 'POST' : 'GET', signal: AbortSignal.timeout(30_000),
      headers: { authorization: `Bearer ${TOKEN}`, ...(corpo && { 'content-type': 'application/json' }) }, body: corpo && JSON.stringify(corpo) });
  } catch { throw new Error('A API da Meta não respondeu.'); }
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`A Meta recusou o pedido (${v.error?.code ?? r.status}).`);
  return v;
}
export const conferir = () => chamar(`${NUMERO}?fields=display_phone_number,verified_name`);

export async function enviar(conversa, texto) {
  if (!autorizado(conversa.contato.slice(3))) throw new Error('Este telefone não está na lista de autorizados.');
  const ultima = banco.eventos(conversa.id).findLast((e) => e.tipo === 'cliente');
  if (!ultima || Date.now() - Date.parse(ultima.criado) > JANELA_MS) throw new Error('A janela de 24 horas fechou. A Meta só aceita modelo aprovado.');
  await chamar(`${NUMERO}/messages`, { messaging_product: 'whatsapp', recipient_type: 'individual',
    to: `+${banco.ajuste(conversa.contato)}`, type: 'text', text: { preview_url: false, body: texto } });
}

let avisar = () => {};
export const aoMudar = (fn) => { avisar = fn; };
export function tratar(entrega) {
  for (const { field, value: v } of (entrega.entry || []).flatMap((e) => e.changes || [])) {
    if (field !== 'messages' || v?.metadata?.phone_number_id !== NUMERO) continue;
    for (const m of v.messages || []) {
      const pessoa = (v.contacts || []).find((c) => c.wa_id === m.from);
      entrar({ canal: 'mt', telefone: m.from, endereco: m.from, nome: pessoa?.profile?.name, msg: m.id, tipo: m.type,
        corpo: m.text?.body ?? m[m.type]?.caption });
    }
    for (const s of v.statuses || []) {
      const msg = `falha-${s.id}`;
      const c = s.status === 'failed' && !banco.jaRecebida(msg) && banco.conversaPorContato(`mt-${normalizar(s.recipient_id)}`);
      if (!c) continue;
      banco.registrar(c.id, 'sistema', `O WhatsApp não entregou uma mensagem (erro ${s.errors?.[0]?.code ?? 'desconhecido'}).`, { msg });
      if (c.estado !== 'pessoa') banco.mudarConversa(c.id, { estado: 'aguardando', motivo: 'Mensagem não entregue' });
      avisar(c.id);
    }
  }
}

const igual = (a, b) => { const x = Buffer.from(String(a ?? '')), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
// Porta separada: o endereço público chega só aqui, nunca ao painel.
export function ligar(porta) {
  http.createServer(async (req, res) => {
    const fim = (codigo, texto = '') => { res.writeHead(codigo, { 'content-type': 'text/plain' }); res.end(texto); };
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname !== '/meta') return fim(404);
      if (req.method === 'GET') {
        const q = u.searchParams;
        return q.get('hub.mode') === 'subscribe' && igual(q.get('hub.verify_token'), VERIFICAR) ? fim(200, q.get('hub.challenge') || '') : fim(403);
      }
      if (req.method !== 'POST') return fim(405);
      const partes = []; let tamanho = 0;
      for await (const p of req) { partes.push(p); tamanho += p.length; if (tamanho > 3_500_000) return fim(413); }
      const bruto = Buffer.concat(partes);
      if (!igual(req.headers['x-hub-signature-256'], `sha256=${createHmac('sha256', SEGREDO).update(bruto).digest('hex')}`)) return fim(401);
      tratar(JSON.parse(bruto));
      fim(200);
    } catch (e) { console.error(e.message); fim(500); }
  }).listen(porta, '127.0.0.1', () => console.log(`API oficial: recebimento em http://localhost:${porta}/meta`));
}
