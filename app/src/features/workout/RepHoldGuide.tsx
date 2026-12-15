// Y42: guia de "segurar cada repetição" (reabilitação e controle): conta a repetição, o "prepare" e
// os segundos segurando, com vibração a cada troca. No fim, marca a série (e começa o descanso).
import { useEffect, useRef, useState } from 'react';
import { useNow } from '../../hooks/use-now';
import { REP_HOLD_GAP, repHoldPhase } from '../../domain/set-schemes';
import { Sheet } from '../../ui/Sheet';
import { ProgressRing } from '../../ui/ProgressRing';

export function RepHoldGuide({ open, name, set, reps, hold, onClose, onDone }: {
  open: boolean; name: string; set: number; reps: number; hold: number; onClose: () => void; onDone: () => void;
}) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const now = useNow(200, open && startedAt !== null);
  useEffect(() => { if (!open) setStartedAt(null); }, [open]);
  const at = startedAt === null ? null : repHoldPhase(Math.max(0, (now - startedAt) / 1000), reps, hold);
  // vibra quando muda de "prepare" para "segure" (e no fim)
  const seen = useRef('');
  const mark = at ? `${at.rep}-${at.phase}` : '';
  useEffect(() => {
    if (!at || mark === seen.current) return;
    seen.current = mark;
    if (typeof navigator.vibrate === 'function') navigator.vibrate(at.phase === 'done' ? [0, 80, 60, 80] : at.phase === 'hold' ? 60 : 25);
  }, [at, mark]);
  const span = at?.phase === 'hold' ? hold : REP_HOLD_GAP;
  return (
    <Sheet title={`Segurar cada repetição: ${name}`} open={open} onClose={onClose}>
      <p className="text-sm text-muted">Série {set}: {reps} repetições, segurando {hold} s em cada uma, com {REP_HOLD_GAP} s para preparar a próxima.</p>
      {!at ? (
        <button type="button" onClick={() => { seen.current = ''; setStartedAt(Date.now()); }} className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">Começar o guia</button>
      ) : at.phase === 'done' ? (
        <div className="mt-4 grid gap-2">
          <p role="status" className="text-center text-lg font-black text-success">Pronto: {reps} repetições</p>
          <button type="button" onClick={() => { onDone(); onClose(); }} className="h-12 rounded-xl bg-primary text-base font-bold text-white">Marcar a série {set} como feita</button>
        </div>
      ) : (
        <div role="timer" aria-label={`Repetição ${at.rep} de ${reps}: ${at.phase === 'hold' ? 'segure' : 'prepare'}`} className="mt-4 flex flex-col items-center gap-2">
          <div className="relative flex items-center justify-center">
            <ProgressRing fraction={at.left / span} label="" size={160} tone={at.phase === 'hold' ? 'primary' : 'warning'} />
            <span aria-hidden="true" className="absolute text-6xl font-black tabular-nums">{at.left}</span>
          </div>
          <p className={`text-2xl font-black ${at.phase === 'hold' ? 'text-info' : 'text-warning'}`}>{at.phase === 'hold' ? 'Segure' : 'Prepare'}</p>
          <p className="text-muted">Repetição {at.rep} de {reps}</p>
          <button type="button" onClick={() => setStartedAt(null)} className="h-11 rounded-xl px-4 font-semibold text-muted">Recomeçar</button>
        </div>
      )}
    </Sheet>
  );
}
