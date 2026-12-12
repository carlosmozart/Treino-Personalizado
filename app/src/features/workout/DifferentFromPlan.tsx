import { useState } from 'react';
import { DAY_FULL_NAMES, type Workout } from '../../domain/model';
import { editPlan } from '../../domain/plan-edit';
import { applyPlanChanges, describeChange, planChanges, type PlanChange } from '../../domain/plan-diff';
import { rotationLetter } from '../../domain/rotation';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';

/**
 * Y26 "Diferente do plano": trocas, séries, repetições, tempo, carga travada e o que ficou de fora,
 * cada um com a sua marca. Só o que for marcado vai para o plano.
 */
export function DifferentFromPlan({ workout }: { workout: Workout }) {
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  // a lista é a do fim do treino: levar ao plano não a faz sumir, só marca como levado
  const [changes] = useState<PlanChange[]>(() => planChanges(workout.planId ? data?.plans[workout.planId] : undefined, workout));
  const [picked, setPicked] = useState<string[]>([]);
  const [applied, setApplied] = useState<string[]>([]);
  const plan = workout.planId ? data?.plans[workout.planId] : undefined;
  if (!plan || !workout.dayKey || !changes.length) return null;
  const k = workout.dayKey;
  const name = plan.days[k]?.name || (plan.rotation ? `treino ${rotationLetter(plan, k)}` : DAY_FULL_NAMES[k]);
  const open = changes.filter(c => !applied.includes(c.id));
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const apply = () => {
    const chosen = open.filter(c => picked.includes(c.id));
    if (!chosen.length) return;
    run((d, now) => editPlan(d, plan.id, p => applyPlanChanges(p, k, chosen, d), now));
    setApplied(a => [...a, ...chosen.map(c => c.id)]);
    setPicked([]);
  };
  return (
    <section aria-label="Diferente do plano" className="mt-5 rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Diferente do plano</h2>
      <p className="text-sm text-muted">Hoje saiu diferente de {name}. Marque o que deve ficar assim no plano; o resto continua como está.</p>
      <ul className="mt-2 divide-y divide-line">
        {changes.map(c => (
          <li key={c.id} className="py-1">
            {applied.includes(c.id) ? (
              <p className="flex min-h-11 items-center gap-3 text-sm"><Icon name="check" className="size-5 shrink-0 text-success" /><span className="min-w-0 flex-1">{describeChange(c)}</span><span className="font-semibold text-success">No plano</span></p>
            ) : (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="size-5 shrink-0 accent-[var(--color-primary)]" />
                <span className="min-w-0 flex-1">{describeChange(c)}</span>
              </label>
            )}
          </li>
        ))}
      </ul>
      {open.length > 0 && (
        <button type="button" onClick={apply} disabled={!picked.length}
          className="mt-2 h-11 w-full rounded-xl bg-primary text-sm font-bold text-white disabled:opacity-50">
          {picked.length ? `Levar ao plano (${picked.length})` : 'Marque o que levar ao plano'}
        </button>
      )}
    </section>
  );
}
