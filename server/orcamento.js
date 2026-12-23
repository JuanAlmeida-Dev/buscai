import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const hoje = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD, fuso local

// Contador diário de tokens. Fica em disco para sobreviver a restarts.
export function criarOrcamento({ pasta, limite }) {
  const arquivo = pasta && join(pasta, 'uso.json');
  let uso = { dia: hoje(), tokens: 0 };

  try {
    if (arquivo) uso = JSON.parse(readFileSync(arquivo, 'utf8'));
  } catch {
    // Primeira execução.
  }

  const atual = () => {
    if (uso.dia !== hoje()) uso = { dia: hoje(), tokens: 0 };
    return { tokens: uso.tokens, limite };
  };

  return {
    atual,
    esgotado: () => atual().tokens >= limite,
    somar(tokens) {
      atual();
      uso.tokens += tokens;
      if (arquivo) {
        mkdirSync(pasta, { recursive: true });
        writeFileSync(arquivo, JSON.stringify(uso));
      }
    },
  };
}
