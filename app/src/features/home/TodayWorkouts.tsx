import { toDateKey } from '../../domain/dates';
import { withoutWeekday } from '../../domain/text';
import { volumeOptions, workoutVolume } from '../../domain/workouts';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { Icon } from '../../ui/Icon';
import { formatNumber, plural } from '../../ui/format';
import { useWorkoutUi } from '../workout/workout-ui';
import { goToHelp } from '../help/help-nav';

/**
 * Y13: cada treino feito hoje com a sua linha no Início (dois no mesmo dia, ou um livre além do
 * plano). Tocar abre o resumo dele; com outro treino em andamento, abre o Histórico.
 */
export function TodayWorkouts() {
  const data = useAppStore(s => s.data);
  const session = useAppStore(s => s.session);
  if (!data) return null;
  const today = toDateKey(new Date());
  const list = data.workouts.filter(w => w.date === today).sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''));
  if (!list.length) return null;
  const opts = volumeOptions(data);
  const open = (id: string) => {
    if (session) { void goToHelp({ tab: 'progresso', view: 'history' }); return; }
    useWorkoutUi.getState().showSummary(id);
    useUiStore.getState().setTab('treino');
  };
  return (
    <section aria-label="Feito hoje" className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-xs font-semibold text-muted">Feito hoje</p>
      <ul className="mt-1 divide-y divide-line">
        {list.map(w => {
          const title = withoutWeekday(w.dayName ?? '') || 'Treino livre';
          const kg = workoutVolume(w, opts);
          const details = [plural(w.entries.length, 'exercício', 'exercícios'), kg > 0 ? `${formatNumber(kg)} kg` : '', w.durationMin ? `${w.durationMin} min` : '', w.heart ? `${w.heart.avg} bpm de média, ${w.heart.max} máx.${w.heart.watchMin ? ` (${w.heart.watchMin} min no relógio)` : ''}` : ''].filter(Boolean).join(' · ');
          return (
            <li key={w.id}>
              <button type="button" onClick={() => open(w.id)} aria-label={`Abrir ${title}`} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                <Icon name="check" className="size-5 shrink-0 text-success" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{title}</span>
                  <span className="block text-sm text-muted">{details}</span>
                </span>
                <Icon name="descer" className="size-5 shrink-0 -rotate-90 text-faint" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
