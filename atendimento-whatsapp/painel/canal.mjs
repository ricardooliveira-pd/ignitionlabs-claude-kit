// Escolhe o canal de cada conversa pelo início do contato:
//   "sim-" simulado, "wa-" OpenWA, "mt-" API oficial da Meta.
// Um canal novo precisa das mesmas duas funções:
//   aoReceber(fn)            fn({ conversaId, texto, dados }) quando o cliente escreve
//   enviar(contato, texto)   entrega a resposta ao cliente; dá erro se não entregar
import * as contatos from './contatos.mjs';
import * as meta from './meta.mjs';
import * as openwa from './openwa.mjs';

let receber = () => {};
const roteiros = new Map(); // conversaId -> próximas falas do cliente simulado

export const aoReceber = (fn) => { receber = fn; contatos.aoReceber(fn); };
export const simulada = (conversa) => conversa.contato.startsWith('sim-');
export const simularCliente = (conversaId, texto) => receber({ conversaId, texto });
export function iniciarRoteiro(conversaId, falas) {
  const [primeira, ...resto] = falas;
  roteiros.set(conversaId, resto);
  receber({ conversaId, texto: primeira });
}
export async function enviar(conversa, texto) {
  if (conversa.contato.startsWith('mt-')) return meta.enviar(conversa, texto);
  if (!simulada(conversa)) return openwa.enviar(conversa.contato, texto);
  const proxima = roteiros.get(conversa.id)?.shift();
  if (proxima) setTimeout(() => receber({ conversaId: conversa.id, texto: proxima }), 1500);
}
