import { useCallback, useEffect, useState } from 'react';
import { buscarStatus } from './api.js';
import { gravarRecentes, lerRecentes } from './recentes.js';
import { useConversa } from './useConversa.js';
import Busca from './components/Busca.jsx';
import Formatos from './components/Formatos.jsx';
import Logo from './components/Logo.jsx';
import Rodape from './components/Rodape.jsx';
import Turno from './components/Turno.jsx';

const SUGESTOES = [
  'Qual a diferença entre useMemo e useCallback?',
  'Como funciona o event loop do JavaScript?',
  'O que é MCP e quando vale a pena usar?',
  'Quando usar CSS Grid em vez de Flexbox?',
  'O que são tokens em um LLM?',
  'Como centralizar uma div de três jeitos?',
];

export default function App() {
  const [status, setStatus] = useState(null);
  const [falha, setFalha] = useState('');
  const [texto, setTexto] = useState('');
  const [formato, setFormato] = useState('direto');
  const [modelo, setModelo] = useState('');
  const [recentes, setRecentes] = useState(lerRecentes);

  const aoUsar = useCallback((uso) => setStatus((s) => s && { ...s, uso }), []);
  const { turnos, carregando, enviar, parar, reiniciar } = useConversa({ aoUsar });
  const naConversa = turnos.length > 0;

  useEffect(() => {
    buscarStatus()
      .then((s) => {
        setStatus(s);
        setFalha(s.erro ?? '');
      })
      .catch((erro) => setFalha(erro.message));
  }, []);

  // O botão Voltar do navegador sai da conversa e retorna à página inicial.
  useEffect(() => {
    const voltar = () => {
      reiniciar();
      setTexto('');
    };
    window.addEventListener('popstate', voltar);
    return () => window.removeEventListener('popstate', voltar);
  }, [reiniciar]);

  const ultimoId = turnos.at(-1)?.id;
  useEffect(() => {
    if (ultimoId) document.getElementById(ultimoId)?.scrollIntoView({ block: 'start' });
  }, [ultimoId]);

  const buscar = (valor) => {
    const pergunta = valor.trim();
    if (!pergunta || carregando) return;
    if (!naConversa) window.history.pushState({ conversa: true }, '');
    setRecentes((r) => gravarRecentes([pergunta, ...r.filter((x) => x !== pergunta)].slice(0, 8)));
    setTexto('');
    enviar({ pergunta, formato, modelo: modelo || undefined });
  };

  const sugerir = () => {
    const opcoes = SUGESTOES.filter((s) => s !== texto);
    setTexto(opcoes[Math.floor(Math.random() * opcoes.length)]);
    document.getElementById('busca')?.focus();
  };

  const busca = (
    <Busca
      texto={texto}
      aoMudar={setTexto}
      aoBuscar={buscar}
      aoParar={parar}
      carregando={carregando}
      continuando={naConversa}
      maximo={status?.limites.pergunta}
      recentes={recentes}
      aoLimparRecentes={() => setRecentes(gravarRecentes([]))}
    />
  );

  const aviso = falha && (
    <p className="aviso" role="alert">
      {falha}
    </p>
  );

  if (!naConversa) {
    return (
      <div className="pagina">
        <header className="topo-inicio">
          {status?.modo === 'demo' && <span className="selo">Modo demo: respostas simuladas</span>}
          {status?.modo === 'copilot' && status.modelos.length > 0 && (
            <label className="modelo">
              Modelo
              <select value={modelo || status.modelos[0].id} onChange={(e) => setModelo(e.target.value)}>
                {status.modelos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        <main className="inicio">
          <h1>
            <Logo />
          </h1>
          {busca}
          <Formatos valor={formato} aoMudar={setFormato} />
          <div className="botoes">
            <button type="button" onClick={() => buscar(texto)} disabled={!texto.trim()}>
              Perguntar
            </button>
            <button type="button" onClick={sugerir}>
              Sugerir uma pergunta
            </button>
          </div>
          {aviso}
        </main>
        <Rodape uso={status?.uso} />
      </div>
    );
  }

  return (
    <div className="pagina">
      <header className="topo-conversa">
        <button type="button" className="logo-botao" onClick={() => window.history.back()} aria-label="Nova busca">
          <Logo />
        </button>
        {busca}
        <Formatos valor={formato} aoMudar={setFormato} />
      </header>
      <main className="conversa">
        {status?.modo === 'demo' && <span className="selo">Modo demo: respostas simuladas</span>}
        {turnos.map((t) => (
          <Turno key={t.id} turno={t} />
        ))}
      </main>
      <Rodape uso={status?.uso} />
    </div>
  );
}
