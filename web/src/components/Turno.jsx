import { memo, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const componentes = {
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener" />,
  img: ({ alt }) => <em>{alt}</em>, // não carrega imagens externas citadas pelo modelo
};

function resumo({ estado, modelo, tokens, estimado, ms, cortada, restantes }) {
  if (estado === 'gerando') return modelo ? `${modelo} está respondendo` : 'Conectando';
  if (estado !== 'pronto') return estado === 'parado' ? 'Resposta interrompida' : '';
  return [
    modelo,
    `${estimado ? 'cerca de ' : ''}${tokens.toLocaleString('pt-BR')} tokens`,
    `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`,
    cortada && 'cortada no limite de tamanho',
    restantes <= 3 && (restantes === 1 ? 'resta 1 pergunta' : `restam ${restantes} perguntas`),
  ]
    .filter(Boolean)
    .join(' · ');
}

function Turno({ turno }) {
  const [copiado, setCopiado] = useState(false);

  const copiar = async () => {
    await navigator.clipboard.writeText(turno.texto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1500);
  };

  return (
    <article className="turno" id={turno.id} aria-busy={turno.estado === 'gerando'}>
      <h2>{turno.pergunta}</h2>
      <p className="meta" role="status">
        {resumo(turno)}
      </p>
      {turno.estado === 'gerando' && !turno.texto && <div className="esqueleto" aria-hidden="true" />}
      {turno.texto && (
        <div className="resposta">
          <Markdown remarkPlugins={[remarkGfm]} components={componentes}>
            {turno.texto}
          </Markdown>
        </div>
      )}
      {turno.erro && (
        <p className="aviso" role="alert">
          {turno.erro}
        </p>
      )}
      {turno.texto && turno.estado !== 'gerando' && (
        <button type="button" className="copiar" onClick={copiar}>
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      )}
    </article>
  );
}

export default memo(Turno);
