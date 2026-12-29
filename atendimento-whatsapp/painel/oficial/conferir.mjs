// Confere se o token e o ID do número funcionam. Não envia mensagem.
import * as meta from '../meta.mjs';
if (!meta.configurado) { console.log('Preencha os quatro valores em oficial/.env.'); process.exit(1); }
try { const n = await meta.conferir(); console.log(`Certo: ${n.verified_name || 'sem nome'}, final ${String(n.display_phone_number).slice(-4)}.`); }
catch (e) { console.log(e.message); process.exit(1); }
