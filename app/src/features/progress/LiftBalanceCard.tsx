import { toDateKey } from '../../domain/dates';
import { LIFT_NAME, liftBalance } from '../../domain/lift-balance';
import { useAppStore } from '../../store';
import { formatNumber } from '../../ui/format';

/** M44: os levantamentos principais comparados em pares, com o lado mais fraco apontado. */
export function LiftBalanceCard() {
  const workouts = useAppStore(s => s.data?.workouts);
  if (!workouts) return null;
  const pairs = liftBalance(workouts, toDateKey(new Date()));
  return (
    <section aria-label="Equilíbrio entre exercícios" className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Equilíbrio entre exercícios</h2>
      {pairs.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Compara supino reto com remada curvada, agachamento com terra e supino com desenvolvimento (com barra), pelo 1RM estimado dos últimos 4 meses. Faça os dois de um par para ver.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {pairs.map(p => (
            <li key={`${p.a}-${p.b}`} className="py-2">
              <p className="flex justify-between gap-2 text-sm font-semibold">
                <span className={p.weaker === p.a ? 'text-warning' : ''}>{LIFT_NAME[p.a]} {formatNumber(Math.round(p.aKg))} kg</span>
                <span className="text-faint">×</span>
                <span className={`text-right ${p.weaker === p.b ? 'text-warning' : ''}`}>{LIFT_NAME[p.b]} {formatNumber(Math.round(p.bKg))} kg</span>
              </p>
              <p className={`mt-0.5 text-sm ${p.weaker ? 'text-ink' : 'text-muted'}`}>{p.text}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-faint">1RM estimado pelas séries de até 12 repetições. Referência geral, só para orientar.</p>
    </section>
  );
}
