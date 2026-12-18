// Pré-carregado no servidor de teste: intercepta só a chamada à TypeSafe.
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://api.typesafe.ai/")) return realFetch(input, init);

  const { model, state, questions } = JSON.parse(init.body);
  if (state === "force-error") {
    return new Response(`rejected ${init.headers.Authorization}`, { status: 401 });
  }
  const q = questions.q;
  const answer =
    q.type === "choice"
      ? { type: "choice", choice: Object.keys(q.criteria)[0], confidence: 0.9, probabilities: {} }
      : q.type === "noul"
        ? { type: "noul", noul: 0.6 }
        : { type: "score", score: 1.2, confidence: 0.5, probabilities: {}, legend: {} };
  return Response.json({ model, answers: { q: answer }, usage: { input_tokens: 1, output_tokens: 1 } });
};
