import { CopilotClient } from '@github/copilot-sdk';

const INSTRUCOES = [
  'Você é o Buscaí, um buscador que responde em vez de listar links.',
  'Responda no idioma da pergunta, em Markdown, começando pela resposta direta.',
  'Seja breve. Você não tem acesso à web: se a informação puder ter mudado, avise.',
  'Se não souber, diga que não sabe. Nunca invente fontes nem links.',
].join(' ');

const precoRelativo = (modelo) => {
  const p = modelo.billing?.tokenPrices;
  if (p?.inputPrice == null || p?.outputPrice == null) return Infinity;
  return (p.inputPrice + p.outputPrice) / (p.batchSize || 1);
};

const estimarTokens = (texto) => Math.ceil(texto.length / 4);

// `provider` só é usado nos testes, para trocar o Copilot por um servidor falso.
export function criarCopilot({ token, modelo, pasta, maxResposta, provider }) {
  if (token?.startsWith('ghp_')) {
    throw new Error('Token clássico (ghp_) não funciona com o Copilot. Gere um fine-grained (github_pat_).');
  }

  const client = new CopilotClient({
    mode: 'empty', // desliga o agente: sem shell, arquivos, MCP ou memória
    baseDirectory: pasta,
    gitHubToken: token,
    useLoggedInUser: !token,
    logLevel: 'error',
  });

  let modelos;

  async function listarModelos() {
    if (modelos) return modelos;
    if (provider) return (modelos = [{ id: modelo, nome: modelo }]);

    await client.start();
    const auth = await client.getAuthStatus();
    if (!auth.isAuthenticated) {
      throw new Error('Copilot não autenticado. Preencha COPILOT_GITHUB_TOKEN no .env e reinicie o servidor.');
    }

    const lista = (await client.listModels())
      .filter((m) => !m.policy || m.policy.state === 'enabled')
      .sort((a, b) => precoRelativo(a) - precoRelativo(b));

    modelos = lista.map((m) => ({ id: m.id, nome: m.name }));
    if (!modelos.some((m) => m.id === 'auto')) modelos.push({ id: 'auto', nome: 'Automático' });

    // O primeiro da lista é o padrão: o do .env ou o mais barato de uso geral.
    const padrao = modelo
      ? modelos.findIndex((m) => m.id === modelo)
      : lista.findIndex((m) => precoRelativo(m) < Infinity && !/code/i.test(m.id));
    if (modelo && padrao < 0) {
      const ids = modelos.map((m) => m.id).join(', ');
      modelos = undefined;
      throw new Error(`COPILOT_MODEL="${modelo}" não existe na sua conta. Disponíveis: ${ids}`);
    }
    const inicio = padrao < 0 ? modelos.findIndex((m) => m.id === 'auto') : padrao;
    modelos.unshift(...modelos.splice(inicio, 1));
    return modelos;
  }

  async function abrirConversa(modeloId) {
    const sessao = await client.createSession({
      model: modeloId,
      provider,
      streaming: true,
      availableTools: [], // nenhuma ferramenta: o prompt cai de milhares para dezenas de tokens
      onPermissionRequest: () => ({ kind: 'reject' }),
      infiniteSessions: { enabled: false }, // evita chamadas extras de compactação
      memory: { enabled: false },
      systemMessage: { mode: 'replace', content: INSTRUCOES },
    });
    let historico = estimarTokens(INSTRUCOES);

    return {
      async perguntar(prompt, { aoTexto, sinal }) {
        if (sinal.aborted) return { tokens: 0, estimado: false, cortada: false };
        let texto = '';
        let cortada = false;
        let uso = 0;
        const abortar = () => sessao.abort().catch(() => {});

        const desligar = [
          sessao.on('assistant.message_delta', ({ data }) => {
            if (cortada || sinal.aborted) return;
            const pedaco = data.deltaContent.slice(0, maxResposta - texto.length);
            texto += pedaco;
            if (pedaco) aoTexto(pedaco);
            if (texto.length >= maxResposta) {
              cortada = true;
              abortar();
            }
          }),
          sessao.on('assistant.usage', ({ data }) => {
            uso += (data.inputTokens ?? 0) + (data.outputTokens ?? 0);
          }),
        ];
        sinal.addEventListener('abort', abortar, { once: true });

        const resultado = () => {
          historico += estimarTokens(prompt) + estimarTokens(texto);
          // Resposta interrompida não traz uso oficial: estima ~4 caracteres por token.
          return { tokens: uso || historico, estimado: !uso, cortada };
        };

        try {
          await sessao.sendAndWait({ prompt }, 90_000);
          return resultado();
        } catch (erro) {
          if (cortada || sinal.aborted) return resultado();
          abortar(); // no timeout o SDK para de esperar, mas não para de gerar
          erro.uso = resultado();
          throw erro;
        } finally {
          sinal.removeEventListener('abort', abortar);
          desligar.forEach((off) => off());
        }
      },
      async fechar() {
        await sessao.disconnect().catch(() => {});
        await client.deleteSession(sessao.sessionId).catch(() => {});
      },
    };
  }

  return { modo: 'copilot', listarModelos, abrirConversa, encerrar: () => client.stop() };
}
