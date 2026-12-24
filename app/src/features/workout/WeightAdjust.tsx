import { markBigWeightJump } from '../../domain/actions';
import { isAssisted } from '../../domain/assisted';
import { isBodyweight } from '../../domain/load';
import { stepButtons } from '../../domain/load-step';
import { adjustWeights, type SessionExercise } from '../../domain/session';
import { useAppStore } from '../../store';
import { formatNumber } from '../../ui/format';
import { LockMark } from '../../ui/LockMark';

const ADJUSTS = [-5, -0.5, 0.5, 5, 10] as const;
const BUTTON = 'h-11 min-w-[44px] flex-1 rounded-lg bg-surface-2 text-sm font-bold text-muted active:bg-line';

/** Botões que mudam a carga das séries ainda não feitas de um exercício. */
export function WeightAdjust({ ex, index, step }: { ex: SessionExercise; index: number; step: number | undefined }) {
  const update = useAppStore(s => s.updateSession);
  const run = useAppStore(s => s.run);
  // T5: peso do corpo sem carga não tem o que ajustar
  if (ex.sets.every(set => set.done) || (isBodyweight(ex.name) && ex.sets.every(set => set.weight === 0))) return null;
  const what = isAssisted(ex.name) ? 'Ajuda' : 'Carga';
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1" role="group" aria-label={`Ajustar a carga das séries não feitas de ${ex.name}`}>
      <span className="mr-1 flex items-center gap-1 text-xs font-semibold text-faint">{what}{ex.lockWeight && <LockMark />}</span>
      {/* sem espaço ao lado do nome, os botões descem para a linha de baixo */}
      <div className="flex flex-1 basis-[14.75rem] gap-1">
        {/* T23: com a pilha da máquina, um pino para baixo ou para cima */}
        {ex.stack?.length ? ([-1, 1] as const).map(d => (
          <button key={d} type="button" onClick={() => update(s => adjustWeights(s, index, d))}
            aria-label={ex.owned === 'halteres' ? (d > 0 ? 'O próximo halter' : 'O halter anterior') : d > 0 ? 'Um pino a mais' : 'Um pino a menos'} className={BUTTON}>
            {/* Y48: com os halteres da pessoa, de halter em halter */}
            {ex.owned === 'halteres' ? (d > 0 ? 'Halter mais pesado' : 'Halter mais leve') : d > 0 ? '+1 pino' : '−1 pino'}
          </button>
        )) : (step ? stepButtons(step) : ADJUSTS).map(d => (
          <button key={d} type="button" onClick={() => { update(s => adjustWeights(s, index, d)); if (d >= 10) run(markBigWeightJump); }} className={BUTTON}>
            {d > 0 ? '+' : '−'}{formatNumber(Math.abs(d))}
          </button>
        ))}
      </div>
    </div>
  );
}
