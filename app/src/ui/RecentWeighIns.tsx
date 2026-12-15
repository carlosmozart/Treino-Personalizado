import type { WeighIn } from '../domain/model';
import { addDays, type DateKey } from '../domain/dates';
import { formatNumber, relativeDate } from './format';

/** Y45: pesagem com mais de 14 dias chama atenção (o peso de hoje pode estar bem diferente). */
export const STALE_WEIGH_IN_DAYS = 14;

/**
 * Y45: as últimas pesagens antes de `day`, com há quanto tempo ("82,4 kg · há 9 dias"), para uma
 * pesagem velha chamar atenção na hora de pesar de novo.
 */
export function RecentWeighIns({ weighIns, day, max = 3 }: { weighIns: readonly WeighIn[]; day: DateKey; max?: number }) {
  const recent = weighIns.filter(w => w.date < day).slice(-max).reverse();
  if (!recent.length) return null;
  const stale = recent[0]!.date < addDays(day, -STALE_WEIGH_IN_DAYS);
  return (
    <div aria-label="Últimas pesagens" className="mt-2 text-xs text-muted">
      {stale && <p className="font-semibold text-warning">A última pesagem foi {relativeDate(recent[0]!.date, day)}.</p>}
      <p>Últimas: {recent.map(w => `${formatNumber(w.weight)} kg (${relativeDate(w.date, day)})`).join(' · ')}</p>
    </div>
  );
}
