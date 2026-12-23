import express from 'express';
import { config } from './config.js';
import { criarApp } from './app.js';
import { criarOrcamento } from './orcamento.js';
import { criarCopilot } from './copilot.js';
import { criarDemo } from './demo.js';

const { demo, producao, porta, limites, dados, raiz } = config;

const ia = demo
  ? criarDemo()
  : criarCopilot({ token: config.token, modelo: config.modelo, pasta: dados, maxResposta: limites.resposta });
const orcamento = criarOrcamento({ pasta: demo ? null : dados, limite: limites.tokensDia });
const app = criarApp({ ia, orcamento, limites });

if (producao) {
  app.use(express.static(`${raiz}/dist`));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    configFile: `${raiz}/vite.config.js`,
    server: { middlewareMode: true },
  });
  app.use(vite.middlewares);
}

// 127.0.0.1: ninguém na sua rede consegue gastar seus tokens.
const servidor = app.listen(porta, '127.0.0.1', (erro) => {
  if (erro) {
    console.error(erro.code === 'EADDRINUSE' ? `Porta ${porta} ocupada. Mude PORT no .env.` : erro.message);
    process.exit(1);
  }
  console.log(`Buscaí em http://localhost:${porta} (${demo ? 'modo demo, sem tokens' : 'GitHub Copilot'})`);
});

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.once(sinal, async () => {
    servidor.close();
    await ia.encerrar();
    process.exit(0);
  });
}
