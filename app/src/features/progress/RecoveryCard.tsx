import { muscleRecovery, readyText, type RecoveryStatus } from '../../domain/recovery';
import { useNow } from '../../hooks/use-now';
import { useAppStore } from '../../store';

const LABEL: Record<RecoveryStatus, string> = { recuperado: 'Recuperado', recuperando: 'Recuperando', cansado: 'Cansado' };
/** Nomes curtos para caber na coluna. */
const short = (g: string) => g.replace(/^Pernas \((.+)\)$/, '$1').replace('Posterior/Glúteo', 'Posterior/glúteo');
const BAR: Record<RecoveryStatus, string> = { recuperado: 'bg-success', recuperando: 'bg-warning', cansado: 'bg-danger' };

/** M29: quanto cada grupo muscular já se recuperou dos treinos dos últimos dias. */
export function RecoveryCard() {
  const data = useAppStore(s => s.data);
  const now = new Date(useNow(60_000));
  if (!data) return null;
  const list = muscleRecovery(data, now);
  const tired = list.filter(r => r.status !== 'recuperado').length;
  return (
    <section aria-label="Recuperação por músculo" className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Recuperação por músculo</h2>
      <p className="mt-1 text-sm text-muted">
        {tired ? 'Estimativa pelo que você treinou e há quantas horas: grupos grandes e muitas séries levam mais tempo.' : 'Pela estimativa, todos os grupos já descansaram. Se algo ainda dói, vá mais leve.'}
      </p>
      <ul className="mt-3 space-y-2">
        {list.map(r => (
          <li key={r.group} aria-label={`${r.group}: ${r.pct}%, ${LABEL[r.status].toLowerCase()}${r.readyAt ? `, previsão ${readyText(r.readyAt, now)}` : ''}`}
            className="grid grid-cols-[7.5rem_1fr_2.75rem] items-center gap-2 text-sm">
            <span className="truncate font-semibold">{short(r.group)}</span>
            <span className="h-3 rounded-full bg-surface-2"><span className={`block h-3 rounded-full ${BAR[r.status]}`} style={{ width: `${Math.max(4, r.pct)}%` }} /></span>
            <span className="text-right tabular-nums text-muted">{r.pct}%</span>
            {r.readyAt && r.status !== 'recuperado' && <span className="col-span-3 -mt-1 text-xs text-faint">{LABEL[r.status]} · previsão: {readyText(r.readyAt, now)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
