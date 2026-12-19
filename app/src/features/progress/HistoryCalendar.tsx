import { activityLabel } from '../../domain/activities';
import { withoutWeekday } from '../../domain/text';
import { monthGrid, shiftMonth } from '../../domain/calendar';
import { toDateKey, type DateKey } from '../../domain/dates';
import { weekStartSetting, type Activity, type Workout } from '../../domain/model';
import { workoutVolume } from '../../domain/workouts';
import { useVolumeOptions } from '../../hooks/use-volume-options';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';
import { formatNumber, plural } from '../../ui/format';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DAY_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
/** "4,2 t" a partir de uma tonelada, senão "850 kg". */
const liftedShort = (kg: number) => (kg >= 1000 ? `${formatNumber(Math.round(kg / 100) / 10)} t` : `${formatNumber(Math.round(kg))} kg`);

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
  const today = toDateKey(new Date());
  const weeks = monthGrid(month, { workouts, activities }, weekStart, today);
  const cells = weeks.flat().filter(c => c.inMonth);
  const count = cells.reduce((n, c) => n + c.workouts.length, 0);
  const volume = cells.reduce((n, c) => n + c.workouts.reduce((t, w) => t + workoutVolume(w, opts), 0), 0);
  const thisMonth = today.slice(0, 7);
  const first = [...workouts.map(w => w.date), ...activities.map(a => a.date)].sort()[0]?.slice(0, 7) ?? thisMonth;
  const go = (delta: number) => { onSelect(null); onMonth(shiftMonth(month, delta)); };
  return (
    <section aria-label={`Calendário de ${monthName(month)}`} className="rounded-2xl border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => go(-1)} disabled={month <= first} aria-label="Mês anterior"
          className="grid size-11 place-items-center rounded-xl text-muted disabled:opacity-30"><Icon name="esquerda" className="size-5" /></button>
        <div className="text-center">
          <h2 className="font-bold first-letter:uppercase">{monthName(month)}</h2>
          <p className="text-xs text-muted">{plural(count, 'treino', 'treinos')}{volume ? ` · ${liftedShort(volume)}` : ''}</p>
        </div>
        <button type="button" onClick={() => go(1)} disabled={month >= thisMonth} aria-label="Próximo mês"
          className="grid size-11 place-items-center rounded-xl text-muted disabled:opacity-30"><Icon name="direita" className="size-5" /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1" aria-hidden>
        {weeks[0]!.map(c => <span key={c.date} className="text-center text-xs font-semibold text-faint">{DAY_LETTER[new Date(`${c.date}T12:00`).getDay()]}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map(c => {
          if (!c.inMonth) return <span key={c.date} />;
          const ws = c.workouts;
          const day = Number(c.date.slice(8, 10));
          const vol = ws.reduce((t, w) => t + workoutVolume(w, opts), 0);
          const min = ws.reduce((t, w) => t + (w.durationMin ?? 0), 0);
          const title = ws.length > 1 ? `${ws.length} treinos` : ws[0] ? withoutWeekday(ws[0].dayName ?? '') || 'Treino' : '';
          const metric = vol ? liftedShort(vol) : min ? `${min} min` : '';
          const act = c.activities[0];
          const has = ws.length > 0 || !!act;
          // Y27: dia passado sem nada também abre, para registrar o treino daquele dia
          const label = [`${day} de ${MONTHS[Number(c.date.slice(5, 7)) - 1]}`, title, metric, ...c.activities.map(activityLabel)].filter(Boolean).join(', ');
          return (
            <button key={c.date} type="button" disabled={c.future} aria-pressed={selected === c.date} aria-label={has ? label : `${label}, sem treino`}
              onClick={() => onSelect(selected === c.date ? null : c.date)}
              className={`flex min-h-14 min-w-0 flex-col items-center overflow-hidden rounded-lg px-0.5 py-0.5 text-center
                ${ws.length ? 'bg-primary/15' : act ? 'bg-surface-2' : ''}
                ${selected === c.date ? 'ring-2 ring-primary' : ''} ${c.future ? 'opacity-40' : ''}`}>
              <span className={`text-xs font-semibold ${c.date === today ? 'text-primary underline decoration-2 underline-offset-2' : ws.length ? 'text-ink' : 'text-muted'}`}>{day}</span>
              {title && <span className="line-clamp-2 w-full break-words text-[0.625rem] font-semibold leading-tight">{title}</span>}
              {metric && <span className="w-full truncate text-[0.625rem] leading-tight text-muted">{metric}</span>}
              {!ws.length && act && <span className="line-clamp-2 w-full break-words text-[0.625rem] leading-tight text-muted">{activityLabel(act)}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
