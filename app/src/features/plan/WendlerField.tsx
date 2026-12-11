import { toDateKey } from '../../domain/dates';
import type { PlanExercise } from '../../domain/model';
import { suggestTm, tmStep, weekText, wendlerPosition, wendlerSets } from '../../domain/wendler';
import { useAppStore } from '../../store';
import { formatNumber } from '../../ui/format';
import { NumberField } from '../../ui/NumberField';

/**
 * Y36: 5/3/1 no exercício: liga com uma TM sugerida (90% do melhor 1RM estimado), mostra a semana
 * do ciclo e as cargas de hoje e, depois de um ciclo completo, oferece subir a TM.
 */
export function WendlerField({ ex, onChange }: { ex: PlanExercise; onChange: (patch: Partial<PlanExercise>) => void }) {
  const workouts = useAppStore(s => s.data?.workouts);
  const today = toDateKey(new Date());
  const on = !!ex.tm;
  const toggle = (checked: boolean) => onChange(checked
    ? { tm: suggestTm(workouts ?? [], ex) || 20, tmSince: today }
    : { tm: undefined, tmSince: undefined });
  const pos = on ? wendlerPosition(workouts ?? [], ex.name, ex.tmSince ?? '0000-00-00', today) : null;
  const sets = on && pos ? wendlerSets(ex.tm!, pos.week, ex.increment && ex.increment > 0 ? ex.increment : 2.5) : [];
  const next = on ? Math.round((ex.tm! + tmStep(ex.name)) * 100) / 100 : 0;
  return (
    <div className="mt-2">
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={on} onChange={e => toggle(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />
        <span className="text-sm font-semibold">5/3/1 (cargas pela carga máxima de treino)</span>
      </label>
      {on && pos && (
        <div className="rounded-xl bg-surface-2 p-3">
          <label className="block text-xs font-semibold text-muted">Carga máxima de treino (TM), em kg
            <NumberField label={`Carga máxima de treino de ${ex.name}`} decimal value={ex.tm!} onChange={n => { if (n > 0) onChange({ tm: n }); }} className="mt-1" />
          </label>
          <p className="mt-2 text-sm">
            <span className="font-semibold">Semana {pos.week} de 4{pos.cycle ? ` · ciclo ${pos.cycle + 1}` : ''}:</span> {weekText(pos.week)}
          </p>
          <p className="text-sm text-muted">Hoje: {sets.map(s => `${formatNumber(s.weight)} × ${s.reps}${s.amrap ? '+' : ''}`).join(' · ')}</p>
          <p className="mt-1 text-xs text-faint">A TM costuma ser 90% do seu 1RM. A última série (+) vai até onde der; a semana anda a cada treino feito.</p>
          {pos.cycle > 0 && pos.week === 1 && (
            <button type="button" onClick={() => onChange({ tm: next, tmSince: today })}
              className="mt-2 h-11 w-full rounded-xl bg-primary text-sm font-bold text-white">
              Ciclo completo: subir a TM para {formatNumber(next)} kg
            </button>
          )}
        </div>
      )}
    </div>
  );
}
