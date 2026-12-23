import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));

try {
  process.loadEnvFile(`${raiz}/.env`);
} catch {
  // Sem .env: usa os padrões abaixo.
}

const numero = (nome, padrao) => {
  const valor = Number(process.env[nome]);
  return Number.isFinite(valor) && valor > 0 ? valor : padrao;
};

export const config = {
  raiz,
  dados: `${raiz}/.copilot-data`,
  demo: process.argv.includes('--demo'),
  producao: process.argv.includes('--prod'),
  porta: numero('PORT', 3000),
  token: process.env.COPILOT_GITHUB_TOKEN?.trim() || undefined,
  modelo: process.env.COPILOT_MODEL?.trim() || undefined,
  limites: {
    tokensDia: numero('LIMITE_TOKENS_DIA', 50_000),
    perguntas: numero('MAX_PERGUNTAS_POR_CONVERSA', 10),
    pergunta: numero('MAX_CARACTERES_PERGUNTA', 1000),
    resposta: numero('MAX_CARACTERES_RESPOSTA', 6000),
  },
};
