import { measureSeries } from '../../domain/measurements';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { Icon } from '../../ui/Icon';
import { formatNumber, shortDate } from '../../ui/format';

/** Linha pequena com as últimas medições (até 8). */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="w-14" />;
  const lo = Math.min(...values), hi = Math.max(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 56},${hi === lo ? 10 : 18 - ((v - lo) / (hi - lo)) * 16}`).join(' ');
  return (
    <svg viewBox="0 0 56 20" className="h-5 w-14 shrink-0 text-primary" aria-hidden>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Y29: as medidas no Início. Até quatro, as medidas há menos tempo primeiro, com a última leitura,
 * a diferença para a anterior e a tendência. Tocar abre as medidas em Progresso › Metas. Sem
 * nenhuma medida, o cartão não aparece.
 */
export function MeasuresHome() {
  const data = useAppStore(s => s.data);
  if (!data) return null;
  const series = measureSeries(data)
    .sort((a, b) => b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date))
    .slice(0, 4);
  if (!series.length) return null;
  const open = () => { useUiStore.setState({ progressView: 'goals' }); useUiStore.getState().setTab('progresso'); };
  return (
    <section aria-label="Medidas" className="rounded-2xl border border-line bg-surface p-4">
      <button type="button" onClick={open} aria-label="Medidas: ver todas" className="flex w-full items-center justify-between gap-2 text-left">
        <span className="text-xs font-semibold text-muted">Medidas</span>
        <Icon name="direita" className="size-4 text-faint" />
      </button>
      <ul className="mt-1 divide-y divide-line">
        {series.map(m => {
          const last = m.points.at(-1)!;
          const prev = m.points.at(-2);
          const diff = prev ? Math.round((last.value - prev.value) * 10) / 10 : null;
          return (
            <li key={m.id} className="flex min-h-11 items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{m.label}</span>
                <span className="block text-xs text-muted">{shortDate(last.date)}{diff ? ` · ${diff > 0 ? '+' : '−'}${formatNumber(Math.abs(diff))} ${m.unit}` : ''}</span>
              </span>
              <Spark values={m.points.slice(-8).map(p => p.value)} />
              <span className="w-20 shrink-0 text-right font-bold tabular-nums">{formatNumber(last.value)} {m.unit}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
