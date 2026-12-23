import { useState } from 'react';

export default function Busca({
  texto,
  aoMudar,
  aoBuscar,
  aoParar,
  carregando,
  continuando,
  maximo,
  recentes,
  aoLimparRecentes,
}) {
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(-1);

  const filtro = texto.trim().toLowerCase();
  const itens = recentes.filter((r) => r.toLowerCase().includes(filtro) && r !== texto).slice(0, 6);
  const visivel = aberta && itens.length > 0 && !carregando;

  const fechar = () => {
    setAberta(false);
    setAtivo(-1);
  };

  const enviar = (valor) => {
    fechar();
    aoBuscar(valor);
  };

  const aoTeclar = (e) => {
    if (e.key === 'Escape') return fechar();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    setAberta(true);
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    const total = itens.length + 1; // +1 = nenhum item, o cursor volta ao campo
    if (itens.length) setAtivo((a) => ((a + 1 + passo + total) % total) - 1);
  };

  return (
    <form
      className={`busca ${visivel ? 'aberta' : ''}`}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(visivel && ativo >= 0 ? itens[ativo] : texto);
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && fechar()}
    >
      <div className="campo">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 5 5" />
        </svg>
        <input
          id="busca"
          autoFocus
          autoComplete="off"
          enterKeyHint="search"
          maxLength={maximo}
          value={texto}
          placeholder={continuando ? 'Continue a conversa' : 'Pergunte qualquer coisa'}
          aria-label={continuando ? 'Continue a conversa' : 'Pergunta'}
          role="combobox"
          aria-expanded={visivel}
          aria-controls="recentes"
          aria-activedescendant={visivel && ativo >= 0 ? `recente-${ativo}` : undefined}
          onChange={(e) => {
            aoMudar(e.target.value);
            setAberta(true);
            setAtivo(-1);
          }}
          onClick={() => setAberta(true)}
          onKeyDown={aoTeclar}
        />
        {carregando ? (
          <button type="button" className="parar" onClick={aoParar}>
            Parar
          </button>
        ) : (
          continuando && (
            <button type="submit" disabled={!texto.trim()}>
              Enviar
            </button>
          )
        )}
      </div>
      {visivel && (
        <div className="recentes">
          <ul id="recentes" role="listbox" aria-label="Perguntas recentes">
            {itens.map((item, i) => (
              <li
                key={item}
                id={`recente-${i}`}
                role="option"
                aria-selected={i === ativo}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  // Só preenche: quem decide gastar tokens é você, ao enviar.
                  aoMudar(item);
                  fechar();
                }}
              >
                {item}
              </li>
            ))}
          </ul>
          <button type="button" onClick={aoLimparRecentes}>
            Limpar recentes
          </button>
        </div>
      )}
    </form>
  );
}
