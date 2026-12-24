import { toDateKey } from '../../domain/dates';
import type { DayKey } from '../../domain/ai-plan';
import type { Plan, PlanExercise } from '../../domain/model';
import { suggestTm, tmStep, uses531, weekText, wendlerToday } from '../../domain/wendler';
import { useAppStore } from '../../store';
import { formatNumber } from '../../ui/format';
import { NumberField } from '../../ui/NumberField';

/**
 * Y36: 5/3/1 no exercício: liga com uma TM sugerida (90% do melhor 1RM estimado), mostra o treino
 * do ciclo e as cargas de hoje e, depois de um ciclo completo, oferece subir a TM. Sem histórico nem
 * carga no plano (KT04), pede a TM em vez de inventar uma.
 */
export function WendlerField({ ex, plan, dayKey, onChange }: { ex: PlanExercise; plan: Plan; dayKey: DayKey; onChange: (patch: Partial<PlanExercise>) => void }) {
  const data = useAppStore(s => s.data);
  const workouts = data?.workouts;
  const today = toDateKey(new Date());
  const on = uses531(ex);
  const tm = ex.tm ?? 0;
  const suggested = suggestTm(workouts ?? [], ex);
  const setTm = (kg: number) => onChange({ wendler: true, tm: kg, tmSince: ex.tm && ex.tmSince ? ex.tmSince : today });
  const toggle = (checked: boolean) => onChange(checked
    ? { wendler: true, ...(suggested > 0 ? { tm: suggested, tmSince: today } : {}) }
    : { wendler: undefined, tm: undefined, tmSince: undefined });
  const pos = tm > 0 && data ? wendlerToday(data, plan, dayKey, ex, today) : null;
  const sets = pos?.sets ?? [];
  const next = Math.round((tm + tmStep(ex.name)) * 100) / 100;
  return (
    <div className="mt-2">
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={on} onChange={e => toggle(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />
        <span className="text-sm font-semibold">5/3/1 (cargas pela carga máxima de treino)</span>
      </label>
      {on && (
        <div className="rounded-xl bg-surface-2 p-3">
          <label className="block text-xs font-semibold text-muted">Carga máxima de treino (TM), em kg
            <NumberField label={`Carga máxima de treino de ${ex.name}`} decimal value={tm} onChange={n => { if (n > 0) setTm(n); }} className="mt-1" />
          </label>
          {!pos && (
            <>
              <p className="mt-2 text-sm">Diga a sua TM para o treino abrir com as séries do ciclo. Ela costuma ser 90% do peso que você levanta uma vez só, com boa técnica.</p>
              {suggested > 0 && (
                <button type="button" onClick={() => setTm(suggested)} className="mt-2 h-11 w-full rounded-xl bg-surface text-sm font-semibold">
                  Usar {formatNumber(suggested)} kg, pelo que você já treinou
                </button>
              )}
            </>
          )}
          {pos && <>
          <p className="mt-2 text-sm">
            <span className="font-semibold">Treino {pos.week} de 4 do ciclo{pos.cycle ? ` · ciclo ${pos.cycle + 1}` : ''}:</span> {weekText(pos.week)}
          </p>
          <p className="text-sm text-muted">Hoje: {sets.map(s => `${formatNumber(s.weight)} × ${s.reps}${s.amrap ? '+' : ''}`).join(' · ')}</p>
          <p className="mt-1 text-xs text-faint">A TM costuma ser 90% do seu 1RM. A última série (+) vai até onde der. O ciclo é deste exercício neste dia do plano e anda quando você faz as três séries. Dia leve, semana de deload e treino de outro plano não contam.</p>
          {pos.cycle > 0 && pos.week === 1 && (
            <button type="button" onClick={() => onChange({ tm: next, tmSince: today })}
              className="mt-2 h-11 w-full rounded-xl bg-primary text-sm font-bold text-white">
              Ciclo completo: subir a TM para {formatNumber(next)} kg
            </button>
          )}
          </>}
        </div>
      )}
    </div>
  );
}
