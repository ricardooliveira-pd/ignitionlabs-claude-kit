// Testa o canal OpenWA com um OpenWA falso e banco temporário. Nada vai para o WhatsApp.
import http from 'node:http';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const raiz = new URL('..', import.meta.url);
const segredo = /OPENWA_SEGREDO=(.+)/.exec(readFileSync(new URL('openwa/.env', raiz), 'utf8'))[1];
const pasta = mkdtempSync(join(tmpdir(), 'atendimento-'));
const enviados = []; let estado = 'ready', falhar = false;
const falso = http.createServer(async (req, res) => {
  let s = ''; for await (const p of req) s += p;
  const json = (c, v) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
  if (req.url === '/sessions') return json(200, [{ id: 's1', name: 'atendimento', status: estado, phone: '5551900000000' }]);
  if (req.url.includes('/contacts/check/')) return json(200, { whatsappId: req.url.endsWith('5551977776666') ? '555177776666@c.us' : null });
  if (req.url.endsWith('/phone')) return json(200, { phone: req.url.includes('777') ? '555188887777' : null });
  if (req.url.endsWith('/send-text')) { if (falhar) return json(503, { message: 'x' }); enviados.push(JSON.parse(s)); return json(201, {}); }
  json(404, {});
}).listen(4399, '127.0.0.1');
const painel = spawn(process.execPath, [fileURLToPath(new URL('servidor.mjs', raiz))], {
  env: { ...process.env, PORT: '4398', META_TOKEN: '', BANCO: join(pasta, 't.db'), OPENWA_URL: 'http://127.0.0.1:4399' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => painel.stdout.once('data', r));
const P = 'http://localhost:4398';
const api = async (c, b) => { const r = await fetch(`${P}/api/${c}`, b && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { codigo: r.status, ...(await r.json().then((v) => ({ v }))) }; };
const entregar = async (m, { assinatura } = {}) => {
  const corpo = JSON.stringify({ event: 'message.received', sessionId: 's1', data: { kind: 'individual', type: 'text', fromMe: false, isGroup: false, contact: { pushName: 'Teste' }, ...m } });
  return (await fetch(`${P}/openwa`, { method: 'POST', body: corpo, headers: { 'content-type': 'application/json', 'x-openwa-signature': assinatura ?? `sha256=${createHmac('sha256', segredo).update(corpo).digest('hex')}` } })).status;
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ate(fn, ms = 30_000) { for (const fim = Date.now() + ms; Date.now() < fim; await espera(300)) if (await fn()) return; throw new Error('tempo esgotado'); }
const conversas = async () => (await api('conversas')).v;
const ok = (t) => console.log('ok  ', t);
try {
  assert.equal(await entregar({ id: 'a', chatId: '555188887777@c.us', body: 'oi' }, { assinatura: 'sha256=00' }), 401); ok('assinatura errada: recusada');
  await entregar({ id: 'b', chatId: '555188887777@c.us', body: 'oi' });
  assert.equal((await conversas()).length, 0); ok('telefone fora da lista: ignorado e não gravado');
  assert.equal((await api('whatsapp/ajustes', { autorizados: ['123'], perfil: 'atendimento' })).codigo, 400); ok('telefone inválido: recusado');
  assert.equal((await api('whatsapp/ajustes', { autorizados: ['(51) 98888-7777'], perfil: 'atendimento' })).codigo, 200);
  await entregar({ id: 'c', chatId: '1203@g.us', isGroup: true, kind: 'group', body: 'oi', senderPhone: '555188887777' });
  await entregar({ id: 'd', chatId: '555188887777@c.us', fromMe: true, body: 'oi' });
  assert.equal((await conversas()).length, 0); ok('grupo e mensagem própria: ignorados');
  const m = { id: 'e', chatId: '99@lid', senderPhone: '555188887777', body: 'Oi, qual o preço do cesto?' };
  await entregar(m); await entregar(m);
  await ate(() => enviados.length === 1);
  let [c] = await conversas();
  const ev = (await api(`conversas/${c.id}`)).v.eventos;
  assert.equal(ev.filter((e) => e.tipo === 'cliente').length, 1); ok('nono dígito reconhecido e entrega repetida contada uma vez');
  assert.equal(enviados[0].chatId, '99@lid'); assert.match(enviados[0].text, /79,90/); ok(`IA respondeu no WhatsApp: ${enviados[0].text}`);
  await entregar({ id: 'f', chatId: '777@lid', type: 'voice', body: '' });
  await ate(() => enviados.length === 2); assert.equal((await conversas()).length, 1); ok(`áudio, mesmo contato: ${enviados[1].text}`);
  assert.equal((await api(`conversas/${c.id}/cliente`, { texto: 'x' })).codigo, 400); ok('painel não finge ser cliente em conversa real');
  await api(`conversas/${c.id}/equipe`, { texto: 'Aqui é da equipe.' });
  assert.equal(enviados[2].text, 'Aqui é da equipe.'); ok('resposta da equipe enviada');
  const n = enviados.length;
  assert.equal((await api('whatsapp/iniciar', { telefone: '51977776666', texto: 'Oi' })).codigo, 409); ok('começar com telefone fora da lista: recusado');
  await api('whatsapp/ajustes', { autorizados: ['51988887777', '51977776666', '51900001111'], perfil: 'atendimento' });
  assert.equal((await api('whatsapp/iniciar', { telefone: '51900001111', texto: 'Oi' })).codigo, 404); ok('começar com telefone sem WhatsApp: recusado');
  const nova = (await api('whatsapp/iniciar', { telefone: '51977776666', texto: 'Olá! Posso ajudar com algum produto?' })).v.id;
  assert.equal(enviados.length, n + 1); assert.equal(enviados.at(-1).chatId, '555177776666@c.us');
  await entregar({ id: 'g', chatId: '555177776666@c.us', body: 'Sim, quanto custa o cesto?' });
  await ate(() => enviados.length === n + 2);
  assert.match(enviados.at(-1).text, /79,90/); assert.equal((await api(`conversas/${nova}`)).v.eventos.length >= 3, true); ok(`começou a conversa e a IA continuou: ${enviados.at(-1).text}`);
  falhar = true; await api(`conversas/${c.id}/equipe`, { texto: 'Segunda.' });
  assert.match((await api(`conversas/${c.id}`)).v.eventos.at(-1).texto, /não teve envio confirmado/); ok('falha de envio: aparece no painel, sem repetir');
  falhar = false; await api('whatsapp/ajustes', { autorizados: [], perfil: 'atendimento' });
  await api(`conversas/${c.id}/equipe`, { texto: 'Terceira.' }); assert.equal(enviados.length, n + 2); ok('telefone retirado da lista: nada é enviado');
} finally { painel.kill(); falso.close(); rmSync(pasta, { recursive: true, force: true }); }
