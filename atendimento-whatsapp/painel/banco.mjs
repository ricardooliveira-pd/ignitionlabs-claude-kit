import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

mkdirSync(new URL('./dados/', import.meta.url), { recursive: true });
const db = new DatabaseSync(process.env.BANCO || fileURLToPath(new URL('./dados/atendimento.db', import.meta.url)));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS conversas (
    id INTEGER PRIMARY KEY,
    contato TEXT NOT NULL,          -- identificador do canal; pode não ser telefone
    nome TEXT NOT NULL,
    perfil TEXT NOT NULL,           -- atendimento | sdr
    estado TEXT NOT NULL DEFAULT 'ia', -- ia | aguardando | pessoa | encerrada
    motivo TEXT NOT NULL DEFAULT '',
    instrucao TEXT NOT NULL DEFAULT '',
    dados TEXT NOT NULL DEFAULT '{}',
    custo REAL NOT NULL DEFAULT 0,
    atualizada TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS eventos (
    id INTEGER PRIMARY KEY,
    conversa_id INTEGER NOT NULL REFERENCES conversas(id),
    tipo TEXT NOT NULL,             -- cliente | ia | pessoa | sistema | ferramenta
    texto TEXT NOT NULL,
    dados TEXT NOT NULL DEFAULT '{}',
    criado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS eventos_mensagem ON eventos(json_extract(dados,'$.msg'));
  CREATE INDEX IF NOT EXISTS eventos_conversa ON eventos(conversa_id, id);
`);

const agora = () => new Date().toISOString();
const abrir = (l) => l && { ...l, dados: JSON.parse(l.dados) };

export const criarConversa = ({ contato, nome, perfil }) =>
  Number(db.prepare('INSERT INTO conversas (contato, nome, perfil, atualizada) VALUES (?,?,?,?)')
    .run(contato, nome, perfil, agora()).lastInsertRowid);

export const conversa = (id) => abrir(db.prepare('SELECT * FROM conversas WHERE id = ?').get(id));

export const conversaPorContato = (contato) => abrir(db.prepare('SELECT * FROM conversas WHERE contato = ?').get(contato));
export const jaRecebida = (msg) => !!db.prepare("SELECT 1 FROM eventos WHERE json_extract(dados,'$.msg') = ?").get(msg);
export const ajuste = (chave, padrao) => {
  const l = db.prepare('SELECT valor FROM ajustes WHERE chave = ?').get(chave);
  return l ? JSON.parse(l.valor) : padrao;
};
export const guardarAjuste = (chave, valor) => db.prepare('INSERT INTO ajustes VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(chave, JSON.stringify(valor));

export const conversas = () => db.prepare(`
  SELECT c.*, (SELECT texto FROM eventos e WHERE e.conversa_id = c.id AND e.tipo IN ('cliente','ia','pessoa')
               ORDER BY e.id DESC LIMIT 1) AS ultima,
    (SELECT COUNT(*) FROM eventos e WHERE e.conversa_id = c.id AND e.tipo = 'ferramenta'
               AND json_extract(e.dados,'$.estado') = 'pendente') AS pendentes
  FROM conversas c ORDER BY c.atualizada DESC`).all().map(abrir);

const CAMPOS = ['estado', 'motivo', 'instrucao', 'dados'];
export function mudarConversa(id, mudancas) {
  for (const [campo, valor] of Object.entries(mudancas)) {
    if (!CAMPOS.includes(campo)) throw new Error(`campo inválido: ${campo}`);
    db.prepare(`UPDATE conversas SET ${campo} = ?, atualizada = ? WHERE id = ?`)
      .run(campo === 'dados' ? JSON.stringify(valor) : valor, agora(), id);
  }
}
export const somarCusto = (id, valor) => db.prepare('UPDATE conversas SET custo = custo + ? WHERE id = ?').run(valor, id);

export function registrar(conversaId, tipo, texto, dados = {}) {
  const id = Number(db.prepare('INSERT INTO eventos (conversa_id, tipo, texto, dados, criado) VALUES (?,?,?,?,?)')
    .run(conversaId, tipo, texto, JSON.stringify(dados), agora()).lastInsertRowid);
  db.prepare('UPDATE conversas SET atualizada = ? WHERE id = ?').run(agora(), conversaId);
  return id;
}
export const eventos = (conversaId) =>
  db.prepare('SELECT * FROM eventos WHERE conversa_id = ? ORDER BY id').all(conversaId).map(abrir);
export const evento = (id) => abrir(db.prepare('SELECT * FROM eventos WHERE id = ?').get(id));
export const mudarEvento = (id, dados) =>
  db.prepare('UPDATE eventos SET dados = ? WHERE id = ?').run(JSON.stringify(dados), id);
