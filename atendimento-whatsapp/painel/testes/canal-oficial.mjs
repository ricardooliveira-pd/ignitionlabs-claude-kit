// Testa o canal da API oficial com uma Meta falsa e banco temporário. Nada vai para o WhatsApp.
import http from 'node:http';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const pasta = mkdtempSync(join(tmpdir(), 'oficial-')), banco = join(pasta, 't.db');
const enviados = [];
const falsa = http.createServer(async (req, res) => {
  let s = ''; for await (const p of req) s += p;
  assert.equal(req.headers.authorization, 'Bearer token-teste');
  assert.equal(req.url, '/111/messages');
  enviados.push(JSON.parse(s)); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"messages":[{"id":"w"}]}');
}).listen(4389, '127.0.0.1');
const painel = spawn(process.execPath, [fileURLToPath(new URL('../servidor.mjs', import.meta.url))], { stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, PORT: '4387', BANCO: banco, OPENWA_URL: 'http://127.0.0.1:1', META_URL: 'http://127.0.0.1:4389', META_TOKEN: 'token-teste', META_NUMERO_ID: '111', META_APP_SECRET: 'segredo', META_VERIFICAR: 'verificar' } });
let saida = ''; await new Promise((r) => painel.stdout.on('data', (d) => { saida += d; if (saida.includes('4387') && saida.includes('4388')) r(); }));
const P = 'http://localhost:4387', M = 'http://localhost:4388';
const api = async (c, b) => (await fetch(`${P}/api/${c}`, b && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
const entregar = async (valor, assinatura) => {
  const corpo = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: 'x', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: '111' }, ...valor } }] }] });
  return (await fetch(`${M}/meta`, { method: 'POST', body: corpo, headers: { 'x-hub-signature-256': assinatura ?? `sha256=${createHmac('sha256', 'segredo').update(corpo).digest('hex')}` } })).status;
};
const mensagem = (id, body, from = '555188887777') => ({ contacts: [{ profile: { name: 'Teste' }, wa_id: from }], messages: [{ from, id, timestamp: '1', type: 'text', text: { body } }] });
async function ate(fn) { for (const fim = Date.now() + 30_000; Date.now() < fim; await new Promise((r) => setTimeout(r, 300))) if (await fn()) return; throw new Error('tempo esgotado'); }
const ok = (t) => console.log('ok  ', t);
try {
  const v = (t) => fetch(`${M}/meta?hub.mode=subscribe&hub.challenge=123&hub.verify_token=${t}`);
  assert.equal(await (await v('verificar')).text(), '123'); assert.equal((await v('errado')).status, 403); ok('verificação do webhook');
  assert.equal((await fetch(`${M}/api/conversas`)).status, 404); assert.equal((await fetch(M)).status, 404); ok('a porta pública não mostra o painel');
  assert.equal(await entregar(mensagem('a', 'oi'), 'sha256=00'), 401); ok('assinatura errada: recusada');
  await entregar(mensagem('b', 'oi')); assert.equal((await api('conversas')).length, 0); ok('telefone fora da lista: ignorado');
  await api('whatsapp/ajustes', { autorizados: ['(51) 98888-7777'], perfil: 'atendimento' });
  const m = mensagem('c', 'Oi, qual o preço do cesto?'); await entregar(m); await entregar(m);
  await ate(() => enviados.length === 1);
  const [c] = await api('conversas'); const eventos = async () => (await api(`conversas/${c.id}`)).eventos;
  assert.equal((await eventos()).filter((e) => e.tipo === 'cliente').length, 1); ok('entrega repetida contada uma vez');
  assert.equal(enviados[0].to, '+555188887777'); assert.equal(enviados[0].type, 'text'); assert.match(enviados[0].text.body, /79,90/); ok(`IA respondeu: ${enviados[0].text.body}`);
  const falha = { statuses: [{ id: 'w', status: 'failed', timestamp: '2', recipient_id: '555188887777', errors: [{ code: 131049 }] }] };
  await entregar(falha); await entregar(falha);
  assert.equal((await eventos()).filter((e) => /131049/.test(e.texto)).length, 1); assert.equal((await api(`conversas/${c.id}`)).estado, 'aguardando'); ok('mensagem não entregue: aparece uma vez e espera uma pessoa');
  const db = new DatabaseSync(banco); db.exec("UPDATE eventos SET criado = '2020-01-01T00:00:00.000Z' WHERE tipo = 'cliente'"); db.close();
  await api(`conversas/${c.id}/equipe`, { texto: 'Olá' });
  assert.equal(enviados.length, 1); assert.match((await eventos()).at(-1).texto, /24 horas/); ok('fora das 24 horas: não envia e avisa');
} finally { painel.kill(); falsa.close(); rmSync(pasta, { recursive: true, force: true }); }
