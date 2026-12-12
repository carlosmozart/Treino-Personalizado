import { useState } from 'react';
import type { Workout } from '../../domain/model';
import { workoutCard } from '../../domain/workout-card';
import { shareImage } from '../../platform/share-image';
import { useAppStore } from '../../store';
import { ACCENTS } from '../../ui/theme';
import { useVolumeOptions } from '../../hooks/use-volume-options';

export const APP_NAME = 'Treino Personalizado';

/**
 * S9: o treino como imagem (cartão com números, exercícios e recordes) para mandar ou postar.
 * Y35: `detailed` faz a imagem com todas as séries de cada exercício.
 */
export function ShareImageButton({ w, primary = false, detailed = false }: { w: Workout; primary?: boolean; detailed?: boolean }) {
  const workouts = useAppStore(s => s.data?.workouts);
  const accentId = useAppStore(s => s.data?.settings.accent ?? 'azul');
  const volume = useVolumeOptions();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const share = async () => {
    setBusy(true);
    setStatus('');
    try {
      const accent = ACCENTS.find(a => a.id === accentId)?.hex ?? ACCENTS[0]!.hex;
      // o desenho da imagem só baixa no toque
      const { workoutCardBlob } = await import('./workout-card-image');
      const blob = await workoutCardBlob(workoutCard(workouts ?? [w], w, volume), accent, APP_NAME, detailed);
      const result = await shareImage(blob, `treino-${w.date}${detailed ? '-series' : ''}.png`, w.dayName?.trim() || 'Treino');
      if (result === 'saved') setStatus('Imagem salva nos downloads.');
    } catch {
      setStatus('Não foi possível gerar a imagem.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" onClick={() => void share()} disabled={busy}
        className={`h-11 rounded-xl px-4 font-semibold disabled:opacity-60 ${primary ? 'bg-primary text-white' : 'bg-surface-2'}`}>
        {busy ? 'Gerando imagem…' : detailed ? 'Imagem com todas as séries' : 'Compartilhar como imagem'}
      </button>
      {status && <p role="status" className="w-full text-center text-sm text-muted">{status}</p>}
    </>
  );
}
