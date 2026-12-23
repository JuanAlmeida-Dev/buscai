const n = (valor) => valor.toLocaleString('pt-BR');

export default function Rodape({ uso }) {
  return (
    <footer className="rodape">
      <span>Respostas geradas por IA, sem busca na web. Confira o que for importante.</span>
      {uso && (
        <label className="uso">
          {n(uso.tokens)} de {n(uso.limite)} tokens hoje
          <meter min="0" max={uso.limite} high={uso.limite * 0.8} value={uso.tokens} />
        </label>
      )}
    </footer>
  );
}
