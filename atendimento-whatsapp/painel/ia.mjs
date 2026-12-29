// Motor de IA. Para testes locais, usa o Claude já instalado neste computador.
// Para atender clientes de verdade, troque só este arquivo por uma chamada à API com chave própria.
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

const MODELO = process.env.MODELO || 'claude-sonnet-5-6';
const LIMITE_MS = 60_000;

export function perguntar({ sistema, texto, formato }) {
  return new Promise((resolver, recusar) => {
    const p = spawn('claude', [
      '-p', '--safe-mode', '--tools', '', '--strict-mcp-config', '--disable-slash-commands',
      '--no-session-persistence', '--output-format', 'json', '--model', MODELO,
      '--system-prompt', sistema, '--json-schema', JSON.stringify(formato),
    ], { cwd: tmpdir(), timeout: LIMITE_MS });
    let saida = '', erro = '';
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (erro += d));
    p.on('error', recusar);
    p.on('close', (codigo) => {
      try {
        const r = JSON.parse(saida);
        if (r.is_error || !r.structured_output) throw new Error(String(r.result || 'sem resposta estruturada'));
        resolver({ resposta: r.structured_output, custo: r.total_cost_usd || 0 });
      } catch (e) {
        recusar(new Error(`IA falhou (código ${codigo}): ${e.message} ${erro.slice(0, 200)}`));
      }
    });
    p.stdin.on('error', () => {});
    p.stdin.end(texto);
  });
}
