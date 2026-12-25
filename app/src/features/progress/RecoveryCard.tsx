import type { RecoveryStatus } from '../../domain/recovery';
import { recoveryView } from '../../domain/stats-view';
import { useNow } from '../../hooks/use-now';
import { useAppStore } from '../../store';

const BAR: Record<RecoveryStatus, string> = { recuperado: 'bg-success', recuperando: 'bg-warning', cansado: 'bg-danger' };

/** M29: quanto cada grupo muscular já se recuperou dos treinos dos últimos dias. */
export function RecoveryCard() {
  const data = useAppStore(s => s.data);
  const now = new Date(useNow(60_000));
  if (!data) return null;
  const { intro, rows } = recoveryView(data, now);
  return (
    <section aria-label="Recuperação por músculo" className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Recuperação por músculo</h2>
      <p className="mt-1 text-sm text-muted">{intro}</p>
      <ul className="mt-3 space-y-2">
        {rows.map(r => (
          <li key={r.group} aria-label={r.said}
            className="grid grid-cols-[7.5rem_1fr_2.75rem] items-center gap-2 text-sm">
            <span className="truncate font-semibold">{r.name}</span>
            <span className="h-3 rounded-full bg-surface-2"><span className={`block h-3 rounded-full ${BAR[r.status]}`} style={{ width: `${Math.max(4, r.percent)}%` }} /></span>
            <span className="text-right tabular-nums text-muted">{r.percent}%</span>
            {r.note && <span className="col-span-3 -mt-1 text-xs text-faint">{r.note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
