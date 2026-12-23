const OPCOES = [
  ['direto', 'Direto'],
  ['passos', 'Passo a passo'],
  ['codigo', 'Código'],
];

export default function Formatos({ valor, aoMudar }) {
  return (
    <fieldset className="formatos">
      <legend className="so-leitor">Formato da resposta</legend>
      {OPCOES.map(([id, nome]) => (
        <label key={id}>
          <input type="radio" name="formato" checked={valor === id} onChange={() => aoMudar(id)} />
          <span>{nome}</span>
        </label>
      ))}
    </fieldset>
  );
}
