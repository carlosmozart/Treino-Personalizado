import { shiftMonth } from '../../domain/calendar';
import { toDateKey, type DateKey } from '../../domain/dates';
import { calendarMonth } from '../../domain/history-view';
import { weekStartSetting, type Activity, type Workout } from '../../domain/model';
import { useVolumeOptions } from '../../hooks/use-volume-options';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';

/**
 * Y22: o histórico num calendário do mês. Cada dia mostra o nome do treino e o volume (ou a
 * duração, quando não há carga); tocar num dia mostra os treinos dele embaixo.
 */
export function HistoryCalendar({ workouts, activities, month, onMonth, selected, onSelect }: {
  workouts: readonly Workout[]; activities: readonly Activity[]; month: string; onMonth: (m: string) => void;
  selected: DateKey | null; onSelect: (d: DateKey | null) => void;
}) {
  const weekStart = useAppStore(s => (s.data ? weekStartSetting(s.data.settings) : 'seg'));
  const opts = useVolumeOptions();
  const { title, summary, back, forward, letters, weeks } = calendarMonth({ workouts, activities }, month, weekStart, toDateKey(new Date()), opts);
  const go = (delta: number) => { onSelect(null); onMonth(shiftMonth(month, delta)); };
  return (
    <section aria-label={`Calendário de ${title.toLowerCase()}`} className="rounded-2xl border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => go(-1)} disabled={!back} aria-label="Mês anterior"
          className="grid size-11 place-items-center rounded-xl text-muted disabled:opacity-30"><Icon name="esquerda" className="size-5" /></button>
        <div className="text-center">
          <h2 className="font-bold">{title}</h2>
          <p className="text-xs text-muted">{summary}</p>
        </div>
        <button type="button" onClick={() => go(1)} disabled={!forward} aria-label="Próximo mês"
          className="grid size-11 place-items-center rounded-xl text-muted disabled:opacity-30"><Icon name="direita" className="size-5" /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1" aria-hidden>
        {letters.map((l, i) => <span key={i} className="text-center text-xs font-semibold text-faint">{l}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((c, i) => {
          if (!c) return <span key={i} />;
          const { title, metric } = c, trained = c.workouts.length > 0;
          // Y27: dia passado sem nada também abre, para registrar o treino daquele dia
          return (
            <button key={c.date} type="button" disabled={c.future} aria-pressed={selected === c.date} aria-label={c.label}
              onClick={() => onSelect(selected === c.date ? null : c.date)}
              className={`flex min-h-14 min-w-0 flex-col items-center overflow-hidden rounded-lg px-0.5 py-0.5 text-center
                ${trained ? 'bg-primary/15' : c.activity ? 'bg-surface-2' : ''}
                ${selected === c.date ? 'ring-2 ring-primary' : ''} ${c.future ? 'opacity-40' : ''}`}>
              <span className={`text-xs font-semibold ${c.today ? 'text-primary underline decoration-2 underline-offset-2' : trained ? 'text-ink' : 'text-muted'}`}>{c.day}</span>
              {title && <span className="line-clamp-2 w-full break-words text-[0.625rem] font-semibold leading-tight">{title}</span>}
              {metric && <span className="w-full truncate text-[0.625rem] leading-tight text-muted">{metric}</span>}
              {c.activity && <span className="line-clamp-2 w-full break-words text-[0.625rem] leading-tight text-muted">{c.activity}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
