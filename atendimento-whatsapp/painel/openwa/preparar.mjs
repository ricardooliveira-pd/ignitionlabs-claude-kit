// Cria as chaves locais do OpenWA uma única vez. Não mostra os valores.
import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const arquivo = new URL('.env', import.meta.url);
if (existsSync(arquivo)) console.log('As chaves já existem.');
else {
  writeFileSync(arquivo, `OPENWA_CHAVE=${randomBytes(32).toString('hex')}\nOPENWA_SEGREDO=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
  console.log('Chaves criadas em openwa/.env.');
}
