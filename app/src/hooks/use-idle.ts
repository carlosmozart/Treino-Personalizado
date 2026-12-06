import { useEffect, useState } from 'react';

/** Y8: 15 minutos sem tocar na tela no treino (fora do descanso) deixam a tela apagar. */
export const IDLE_SCREEN_MS = 15 * 60_000;

/**
 * Fica `true` depois de `ms` sem toque nem tecla. Enquanto `busy` (um descanso correndo), nunca fica
 * parado; quando `busy` acaba, a conta recomeça do zero. Um toque volta a `false` na hora.
 */
export function useIdle(ms: number, busy: boolean): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(false);
    if (busy) return;
    let timer = setTimeout(() => setIdle(true), ms);
    const wake = () => {
      clearTimeout(timer);
      setIdle(false);
      timer = setTimeout(() => setIdle(true), ms);
    };
    const opts = { passive: true, capture: true } as const;
    window.addEventListener('pointerdown', wake, opts);
    window.addEventListener('keydown', wake, opts);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', wake, opts);
      window.removeEventListener('keydown', wake, opts);
    };
  }, [ms, busy]);
  return idle;
}
