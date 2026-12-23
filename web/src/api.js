export async function buscarStatus() {
  const res = await fetch('/api/status');
  if (!res.ok) throw new Error('O servidor não respondeu.');
  return res.json();
}

// Lê a resposta NDJSON e entrega um evento por linha.
export async function* perguntar(corpo, sinal) {
  const res = await fetch('/api/perguntar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
    signal: sinal,
  });

  if (!res.ok) {
    const { erro } = await res.json().catch(() => ({}));
    throw new Error(erro ?? `Erro ${res.status} no servidor.`);
  }

  const leitor = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let resto = '';
  while (true) {
    const { done, value } = await leitor.read();
    if (done) return;
    const linhas = (resto + value).split('\n');
    resto = linhas.pop();
    for (const linha of linhas) if (linha) yield JSON.parse(linha);
  }
}
