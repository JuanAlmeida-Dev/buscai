import { useCallback, useRef, useState } from 'react';
import { buscarStatus, perguntar } from './api.js';

export function useConversa({ aoUsar }) {
  const [turnos, setTurnos] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const conversaId = useRef(null);
  const controle = useRef(null);

  const enviar = useCallback(
    async ({ pergunta, formato, modelo }) => {
      if (controle.current) return;
      const atual = new AbortController();
      controle.current = atual;
      setCarregando(true);

      const id = crypto.randomUUID();
      const mudar = (fn) => setTurnos((ts) => ts.map((t) => (t.id === id ? { ...t, ...fn(t) } : t)));
      setTurnos((ts) => [...ts, { id, pergunta, texto: '', estado: 'gerando' }]);

      try {
        const corpo = { pergunta, formato, modelo, conversaId: conversaId.current ?? undefined };
        let terminou = false;
        for await (const ev of perguntar(corpo, atual.signal)) {
          if (ev.tipo === 'inicio') {
            conversaId.current = ev.conversaId;
            mudar(() => ({ modelo: ev.modelo }));
          } else if (ev.tipo === 'texto') {
            mudar((t) => ({ texto: t.texto + ev.texto }));
          } else if (ev.tipo === 'fim') {
            terminou = true;
            mudar(() => ({ estado: 'pronto', ...ev }));
            aoUsar(ev.uso);
          } else if (ev.tipo === 'erro') {
            throw new Error(ev.mensagem);
          }
        }
        if (!terminou) throw new Error('A conexão com o servidor caiu no meio da resposta.');
      } catch (erro) {
        if (atual.signal.aborted) mudar(() => ({ estado: 'parado' }));
        else mudar(() => ({ estado: 'erro', erro: erro.message }));
        // Sem o evento final, o total vem do servidor, que leva um instante para contabilizar.
        setTimeout(() => buscarStatus().then((s) => aoUsar(s.uso), () => {}), 500);
      } finally {
        if (controle.current === atual) {
          controle.current = null;
          setCarregando(false);
        }
      }
    },
    [aoUsar],
  );

  const parar = useCallback(() => controle.current?.abort(), []);

  const reiniciar = useCallback(() => {
    controle.current?.abort();
    controle.current = null;
    conversaId.current = null;
    setCarregando(false);
    setTurnos([]);
  }, []);

  return { turnos, carregando, enviar, parar, reiniciar };
}
