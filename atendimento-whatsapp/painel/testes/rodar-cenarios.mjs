// Roda todos os cenários no servidor aberto e imprime as conversas para leitura.
const B = 'http://localhost:4310/api/';
const post = (c, b) => fetch(B + c, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (c) => fetch(B + c).then((r) => r.json());
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const cenarios = await get('cenarios');
await Promise.all(cenarios.map(async (s, i) => {
  await espera(i * 700);
  const { id } = await post('simular', { cenario: i });
  let c, parado = 0;
  for (let t = 0; t < 120 && parado < 5; t++) {
    await espera(1000); c = await get(`conversas/${id}`);
    const ult = c.eventos.at(-1)?.tipo;
    parado = !c.pensando && ult !== 'cliente' ? parado + 1 : 0;
  }
  console.log(`\n### ${s.titulo} | #${id} | estado=${c.estado} | ${c.motivo} | US$ ${c.custo.toFixed(4)}\n` + c.eventos.map((e) =>
    e.tipo === 'ferramenta' ? `  [${e.texto} ${e.dados.estado}] ${JSON.stringify(e.dados.entrada)} -> ${JSON.stringify(e.dados.saida)}` : `  ${e.tipo}: ${e.texto}`).join('\n')
    + (Object.keys(c.dados).length ? `\n  dados: ${JSON.stringify(c.dados)}` : ''));
}));
