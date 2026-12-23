import { randomUUID } from 'node:crypto';
import express from 'express';

const FORMATOS = {
  direto: 'Formato: resposta direta em até 120 palavras.',
  passos: 'Formato: passo a passo numerado, em até 200 palavras.',
  codigo: 'Formato: bloco de código completo e funcional, com no máximo 2 frases de explicação.',
};
const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1']);
const VALIDADE = 30 * 60_000;
const MAX_CONVERSAS = 20;

export function criarApp({ ia, orcamento, limites }) {
  const app = express();
  const conversas = new Map();

  const descartar = (id) => {
    conversas.get(id)?.chat.fechar();
    conversas.delete(id);
  };
  const limpar = () => {
    for (const [id, c] of conversas) {
      if (!c.ocupada && Date.now() - c.usadaEm > VALIDADE) descartar(id);
    }
  };

  // Bloqueia sites que apontem um domínio próprio para o seu localhost (DNS rebinding).
  app.use((req, res, next) => {
    if (HOSTS_LOCAIS.has(req.hostname)) return next();
    res.status(403).json({ erro: 'Este app só responde em localhost.' });
  });
  app.use('/api', express.json({ limit: '20kb' }));

  app.get('/api/status', async (_req, res) => {
    const base = { modo: ia.modo, uso: orcamento.atual(), limites };
    try {
      res.json({ ...base, modelos: await ia.listarModelos() });
    } catch (erro) {
      res.json({ ...base, modelos: [], erro: erro.message });
    }
  });

  app.post('/api/perguntar', async (req, res) => {
    limpar();
    const { conversaId, modelo, formato = 'direto' } = req.body ?? {};
    const pergunta = typeof req.body?.pergunta === 'string' ? req.body.pergunta.trim() : '';
    const recusar = (status, erro) => res.status(status).json({ erro });

    if (!pergunta) return recusar(400, 'Digite uma pergunta.');
    if (pergunta.length > limites.pergunta) {
      return recusar(400, `Pergunta longa demais: o limite é ${limites.pergunta} caracteres.`);
    }
    if (!Object.hasOwn(FORMATOS, formato)) return recusar(400, 'Formato inválido.');
    if (orcamento.esgotado()) {
      return recusar(429, 'Limite diário de tokens atingido. Aumente LIMITE_TOKENS_DIA no .env ou volte amanhã.');
    }

    let id = conversaId;
    let conversa = conversas.get(id);
    if (id && !conversa) return recusar(404, 'Esta conversa expirou. Comece uma nova busca.');
    if (conversa?.ocupada) return recusar(409, 'Aguarde a resposta anterior terminar.');
    if (conversa && conversa.perguntas >= limites.perguntas) {
      return recusar(429, `Limite de ${limites.perguntas} perguntas por conversa. Comece uma nova busca.`);
    }

    // Fechar a aba ou clicar em Parar derruba a conexão e interrompe o modelo.
    const controle = new AbortController();
    res.on('close', () => controle.abort());

    if (!conversa) {
      if (conversas.size >= MAX_CONVERSAS) {
        const livre = [...conversas].find(([, c]) => !c.ocupada);
        if (!livre) return recusar(429, 'Muitas conversas abertas ao mesmo tempo.');
        descartar(livre[0]);
      }
      try {
        const modelos = await ia.listarModelos();
        const escolhido = modelo ? modelos.find((m) => m.id === modelo) : modelos[0];
        if (!escolhido) return recusar(400, 'Modelo indisponível.');
        id = randomUUID();
        conversa = { chat: await ia.abrirConversa(escolhido.id), modelo: escolhido.nome, perguntas: 0 };
        conversas.set(id, conversa);
      } catch (erro) {
        return recusar(502, erro.message);
      }
    }

    conversa.ocupada = true;
    conversa.perguntas += 1;

    // NDJSON: um objeto JSON por linha.
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    const enviar = (evento) => {
      if (!res.destroyed) res.write(`${JSON.stringify(evento)}\n`);
    };
    enviar({ tipo: 'inicio', conversaId: id, modelo: conversa.modelo });

    const inicio = Date.now();
    try {
      const fim = await conversa.chat.perguntar(`${pergunta}\n\n${FORMATOS[formato]}`, {
        aoTexto: (texto) => enviar({ tipo: 'texto', texto }),
        sinal: controle.signal,
      });
      orcamento.somar(fim.tokens);
      enviar({
        tipo: 'fim',
        ...fim,
        ms: Date.now() - inicio,
        restantes: limites.perguntas - conversa.perguntas,
        uso: orcamento.atual(),
      });
    } catch (erro) {
      if (erro.uso) orcamento.somar(erro.uso.tokens);
      enviar({ tipo: 'erro', mensagem: erro.message });
    } finally {
      conversa.ocupada = false;
      conversa.usadaEm = Date.now();
      res.end();
    }
  });

  app.use('/api', (_req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
  return app;
}
