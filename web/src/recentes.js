const CHAVE = 'buscai:recentes';

export function lerRecentes() {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE));
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

export function gravarRecentes(lista) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    // Navegação privada ou armazenamento cheio: segue sem histórico.
  }
  return lista;
}
