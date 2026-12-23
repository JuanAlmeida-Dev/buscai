// Exercita o SDK real do Copilot contra um provedor falso local: nenhum token é gasto.
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as esperar } from 'node:timers/promises';
import { CopilotClient } from '@github/copilot-sdk';
import { criarApp } from '../server/app.js';
import { criarCopilot } from '../server/copilot.js';
import { criarOrcamento } from '../server/orcamento.js';

const TOKENS_POR_CHAMADA = 49;
let pedacos;
let recebidos;
let interrompidas;
let falso;
let ia;
const servidores = [];

const ouvir = (alvo) =>
  new Promise((ok) => {
    const s = alvo.listen(0, '127.0.0.1', () => ok(s));
    servidores.push(s);
  });

before(async () => {
  falso = await ouvir(
    http.createServer(async (req, res) => {
      let corpo = '';
      for await (const parte of req) corpo += parte;
      recebidos.push(JSON.parse(corpo));
      let fechou = false;
      res.on('close', () => {
        fechou = true;
        if (!res.writableFinished) interrompidas += 1;
      });
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const enviar = (o) =>
        res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'falso', ...o })}\n\n`);
      for (const content of pedacos) {
        if (fechou) return;
        enviar({ choices: [{ index: 0, delta: { role: 'assistant', content } }] });
        await esperar(20);
      }
      enviar({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
      enviar({ choices: [], usage: { prompt_tokens: 42, completion_tokens: 7, total_tokens: 49 } });
      res.end('data: [DONE]\n\n');
    }),
  );
  ia = criarCopilot({
    modelo: 'falso',
    pasta: mkdtempSync(join(tmpdir(), 'buscai-')),
    maxResposta: 200,
    provider: { type: 'openai', baseUrl: `http://127.0.0.1:${falso.address().port}/v1`, apiKey: 'teste' },
  });
});

beforeEach(() => {
  pedacos = ['Olá ', '**mundo**'];
  recebidos = [];
  interrompidas = 0;
});

after(async () => {
  await ia.encerrar();
  servidores.forEach((s) => s.close());
});

async function subir({ limite = 1000, perguntas = 10 } = {}) {
  const orcamento = criarOrcamento({ limite });
  const app = criarApp({ ia, orcamento, limites: { tokensDia: limite, perguntas, pergunta: 100, resposta: 200 } });
  const base = `http://127.0.0.1:${(await ouvir(app)).address().port}`;
  const perguntar = async (corpo, opcoes) => {
    const res = await fetch(`${base}/api/perguntar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      ...opcoes,
    });
    const texto = await res.text();
    const eventos = res.ok ? texto.trim().split('\n').map((l) => JSON.parse(l)) : [];
    return { status: res.status, eventos, texto: eventos.filter((e) => e.tipo === 'texto').map((e) => e.texto).join('') };
  };
  return { base, orcamento, perguntar };
}

test('responde em streaming, mantém o contexto e não envia ferramentas', async () => {
  const { perguntar, orcamento } = await subir();
  const a = await perguntar({ pergunta: 'oi' });
  assert.equal(a.texto, 'Olá **mundo**');
  assert.ok(a.eventos.filter((e) => e.tipo === 'texto').length > 1);
  assert.equal(a.eventos.at(-1).tokens, TOKENS_POR_CHAMADA);

  const b = await perguntar({ pergunta: 'e agora?', conversaId: a.eventos[0].conversaId });
  assert.equal(b.status, 200);
  assert.equal(recebidos.length, 2);
  assert.deepEqual(recebidos[1].messages.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.equal(recebidos[0].tools, undefined);
  assert.equal(orcamento.atual().tokens, TOKENS_POR_CHAMADA * 2);
});

test('corta respostas longas e interrompe o modelo', async () => {
  pedacos = Array(100).fill('0123456789');
  const { perguntar, orcamento } = await subir();
  const { texto, eventos } = await perguntar({ pergunta: 'escreva muito' });
  const fim = eventos.at(-1);
  assert.equal(texto.length, 200);
  assert.equal(fim.cortada, true);
  assert.equal(fim.estimado, true);
  assert.ok(orcamento.atual().tokens > 0);
  await esperar(100);
  assert.equal(interrompidas, 1);
});

test('fechar a conexão interrompe o modelo e contabiliza o uso', async () => {
  pedacos = Array(100).fill('a ');
  const { perguntar, orcamento } = await subir();
  const aba = new AbortController();
  const pedido = assert.rejects(perguntar({ pergunta: 'oi' }, { signal: aba.signal }));
  while (!recebidos.length) await esperar(10);
  await esperar(100);
  aba.abort();
  await pedido;
  await esperar(300);
  assert.equal(interrompidas, 1);
  assert.ok(orcamento.atual().tokens > 0);
});

test('bloqueia sem chamar o modelo quando um limite é atingido', async () => {
  const dia = await subir({ limite: 40 });
  await dia.perguntar({ pergunta: 'oi' });
  assert.equal((await dia.perguntar({ pergunta: 'de novo' })).status, 429);

  const conversa = await subir({ perguntas: 1 });
  const { eventos } = await conversa.perguntar({ pergunta: 'oi' });
  assert.equal((await conversa.perguntar({ pergunta: 'mais', conversaId: eventos[0].conversaId })).status, 429);
  assert.equal(recebidos.length, 2);
});

test('recusa entradas inválidas', async () => {
  const { base, perguntar } = await subir();
  assert.equal((await perguntar({ pergunta: '  ' })).status, 400);
  assert.equal((await perguntar({ pergunta: 'x'.repeat(101) })).status, 400);
  assert.equal((await perguntar({ pergunta: 'oi', modelo: 'outro' })).status, 400);
  assert.equal((await perguntar({ pergunta: 'oi', formato: 'toString' })).status, 400);
  assert.equal((await perguntar({ pergunta: 'oi', conversaId: 'nada' })).status, 404);
  const simples = await fetch(`${base}/api/perguntar`, { method: 'POST', body: '{"pergunta":"oi"}' });
  assert.equal(simples.status, 400); // sem Content-Type JSON: bloqueia formulário de outro site
  assert.equal(recebidos.length, 0);
});

test('recusa Host externo e token clássico', async () => {
  const { base } = await subir();
  const status = await new Promise((ok) => {
    http.get(`${base}/api/status`, { headers: { Host: 'site-malicioso.com' } }, (r) => ok(r.statusCode));
  });
  assert.equal(status, 403);
  assert.throws(() => criarCopilot({ token: 'ghp_abc' }), /clássico/);
});

test('sem login, explica como configurar o token', async () => {
  const semLogin = criarCopilot({ token: 'github_pat_invalido', pasta: mkdtempSync(join(tmpdir(), 'buscai-')) });
  await assert.rejects(semLogin.listarModelos(), /COPILOT_GITHUB_TOKEN/);
  await semLogin.encerrar();
});

test('usa o modelo mais barato de uso geral, ou o do .env', async (t) => {
  const criar = (id, preco, state = 'enabled') => ({
    id,
    name: id,
    policy: { state },
    billing: { tokenPrices: { inputPrice: preco, outputPrice: preco * 5, batchSize: 1000 } },
  });
  t.mock.method(CopilotClient.prototype, 'start', async () => {});
  t.mock.method(CopilotClient.prototype, 'getAuthStatus', async () => ({ isAuthenticated: true }));
  t.mock.method(CopilotClient.prototype, 'listModels', async () => [
    criar('caro', 10),
    criar('barato', 2),
    criar('mini-code', 1),
    criar('bloqueado', 0.1, 'disabled'),
  ]);
  const ids = async (modelo) => (await criarCopilot({ modelo, pasta: tmpdir() }).listarModelos()).map((m) => m.id);
  assert.deepEqual(await ids(), ['barato', 'mini-code', 'caro', 'auto']);
  assert.equal((await ids('caro'))[0], 'caro');
  await assert.rejects(ids('inexistente'), /COPILOT_MODEL/);
});
