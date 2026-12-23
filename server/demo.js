import { setTimeout as esperar } from 'node:timers/promises';

const resposta = (prompt, numero) => `**Resposta simulada.** O modo demo não chama o Copilot e não gasta tokens.

Você perguntou: *${prompt.split('\n')[0].replace(/[*_\`<>[\]]/g, '')}*

1. O navegador envia a pergunta para o servidor Node.
2. O servidor chamaria o Copilot com o token guardado no \`.env\`.
3. O texto volta em streaming, pedaço por pedaço, como agora.

\`\`\`js
const conversa = { pergunta: ${numero}, tokens: 0 };
\`\`\`

Para respostas reais, configure o \`.env\` e rode \`npm run dev\`.`;

export function criarDemo() {
  return {
    modo: 'demo',
    listarModelos: async () => [{ id: 'demo', nome: 'Simulado' }],
    async abrirConversa() {
      let numero = 0;
      return {
        async perguntar(prompt, { aoTexto, sinal }) {
          numero += 1;
          for (const pedaco of resposta(prompt, numero).match(/\S+\s*/g)) {
            if (sinal.aborted) break;
            aoTexto(pedaco);
            await esperar(25);
          }
          return { tokens: 0, estimado: false, cortada: false };
        },
        async fechar() {},
      };
    },
    async encerrar() {},
  };
}
