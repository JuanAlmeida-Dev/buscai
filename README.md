# Buscaí

Chatbot com cara de buscador. O navegador fala com um servidor Node local, que fala com o GitHub Copilot pelo SDK oficial (`@github/copilot-sdk`).

```
React (web/)  →  Express (server/)  →  Copilot SDK  →  GitHub Copilot
   sem token        token no .env
```

## Rodar

Requer Node 20.19+ ou 22.12+.

```bash
npm install
npm run demo   # respostas simuladas, não gasta tokens
```

### Com o Copilot de verdade

1. Crie um [fine-grained token](https://github.com/settings/personal-access-tokens/new) na sua **conta pessoal**, com a permissão de conta **Copilot Requests** e validade curta.
2. Copie `.env.example` para `.env` e preencha `COPILOT_GITHUB_TOKEN`.
3. Rode `npm run dev` e abra http://localhost:3000.

| Comando | O que faz |
| --- | --- |
| `npm run demo` | Interface com respostas simuladas |
| `npm run dev` | Copilot real, com hot reload |
| `npm start` | Build de produção, ainda só em localhost |
| `npm test` | Testa o SDK contra um provedor falso local, sem gastar tokens |

## Proteção do token

- O token só existe no `.env` (ignorado pelo Git) e na memória do servidor. O navegador nunca o recebe.
- O servidor escuta apenas em `127.0.0.1` e recusa outros hosts.
- Antes do primeiro push: `git check-ignore .env` deve imprimir `.env`.
- Vazou? Revogue em https://github.com/settings/personal-access-tokens. Apagar o commit não basta.

## Controle de consumo

- Sessão sem ferramentas de agente e com prompt de sistema curto.
- Modelo mais barato por padrão (ou o de `COPILOT_MODEL`).
- Limites no `.env`: tokens por dia, perguntas por conversa, tamanho da pergunta e da resposta.
- **Parar** ou fechar a aba interrompe a geração no servidor.

O limite diário é verificado antes de cada pergunta, então a última pode ultrapassá-lo um pouco. Respostas interrompidas entram como estimativa. O valor oficial está na página de cobrança do GitHub: configure um orçamento lá também.

## Estrutura

```
server/
  index.js      sobe o servidor
  app.js        rotas, validação e limites
  copilot.js    integração com o SDK
  demo.js       respostas simuladas
  orcamento.js  contador diário de tokens
web/src/
  App.jsx          telas inicial e de conversa
  useConversa.js   estado do chat e streaming
  components/      Busca, Formatos, Turno, Rodape, Logo
test/api.test.js
```
