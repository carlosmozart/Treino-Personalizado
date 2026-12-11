import { DAY_KEYS, type DayKey } from '../../domain/ai-plan';
import { askRestAlarmPermission } from '../workout/rest-alarm-instance';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { Sheet } from '../../ui/Sheet';
import { dayTitle, plural } from '../../ui/format';

/**
 * Y37: mais um treino do plano no mesmo dia (de manhã e de tarde, ou o do dia e um de abdômen).
 * Cada um vira um treino próprio no histórico; a presença do dia já está marcada.
 */
export function AnotherWorkoutSheet({ open, done, onClose }: { open: boolean; done: DayKey; onClose: () => void }) {
  const data = useAppStore(s => s.data);
  const start = useAppStore(s => s.startWorkout);
  const setTab = useUiStore(s => s.setTab);
  const plan = data?.activePlanId ? data.plans[data.activePlanId] : undefined;
  const days = plan ? DAY_KEYS.filter(k => k !== done && plan.days[k].exercises.length > 0) : [];
  const go = (k: DayKey) => {
    askRestAlarmPermission();
    if (plan && start(plan.id, k)) { onClose(); setTab('treino'); }
  };
  return (
    <Sheet title="Mais um treino hoje" open={open} onClose={onClose}>
      <p className="px-1 pb-2 text-sm text-muted">Escolha o treino. Ele fica separado no histórico, com as próprias séries; a presença de hoje já está marcada.</p>
      <ul className="space-y-2">
        {days.map(k => {
          const title = dayTitle(plan!.days[k], k).title;
          return (
            <li key={k}>
              <button type="button" onClick={() => go(k)} aria-label={`Começar ${title}`}
                className="w-full rounded-xl bg-surface-2 px-3 py-3 text-left">
                <span className="block font-semibold">{title}</span>
                <span className="text-sm text-muted">{plural(plan!.days[k].exercises.length, 'exercício', 'exercícios')}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
