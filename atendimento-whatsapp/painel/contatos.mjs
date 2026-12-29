// Regras comuns aos dois canais do WhatsApp: lista de telefones, repetidas e registro.
import * as banco from './banco.mjs';

// Telefones: só dígitos, com 55. No Brasil o WhatsApp às vezes usa o celular sem o nono dígito.
export function normalizar(v) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return /^55\d{2}9\d{8}$/.test(d) ? d.slice(0, 4) + d.slice(5) : d;
}
export const ajustes = () => banco.ajuste('whatsapp', { autorizados: [], perfil: 'atendimento' });
export const guardarAjustes = (v) => banco.guardarAjuste('whatsapp', v);
export const autorizado = (tel) => !!tel && ajustes().autorizados.some((a) => normalizar(a) === tel);

let ignoradas = 0, ultimaIgnorada = '';
export const contagem = () => ({ ignoradas, ultimaIgnorada });

const TIPOS = { image: 'uma imagem', video: 'um vídeo', audio: 'um áudio', voice: 'um áudio', document: 'um documento', sticker: 'uma figurinha', location: 'uma localização', contact: 'um contato', contacts: 'um contato' };
export const tipoAceito = (tipo) => tipo === 'text' || Object.hasOwn(TIPOS, tipo);

let receber = () => {};
export const aoReceber = (fn) => { receber = fn; };
export function entrar({ canal, telefone, endereco, nome, msg, tipo, corpo }) {
  const legenda = String(corpo || '').trim().slice(0, 4000);
  if (!tipoAceito(tipo) || (tipo === 'text' && !legenda)) return;
  const tel = normalizar(telefone);
  if (!autorizado(tel)) { ignoradas++; ultimaIgnorada = tel.slice(-4); return; }
  if (banco.jaRecebida(msg)) return; // os canais repetem a entrega quando não recebem confirmação
  const contato = `${canal}-${tel}`;
  banco.guardarAjuste(contato, endereco);
  const conversaId = banco.conversaPorContato(contato)?.id ?? banco.criarConversa({
    contato, nome: String(nome || `Final ${tel.slice(-4)}`).slice(0, 60), perfil: ajustes().perfil });
  const texto = tipo === 'text' ? legenda : `(o cliente enviou ${TIPOS[tipo]}, que este atendimento não consegue abrir)${legenda ? ` ${legenda}` : ''}`;
  receber({ conversaId, texto, dados: { msg } });
}
