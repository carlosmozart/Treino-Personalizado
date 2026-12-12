import type { DayKey } from '../../domain/ai-plan';
import { groupOf } from '../../data/exercise-library';
import { muscleRecovery, recoveryTip } from '../../domain/recovery';
import { useAppStore } from '../../store';

/** V15: no cartão de hoje, os músculos do treino que ainda se recuperam de um treino recente. */
export function RecoveryTip({ planId, dayKey }: { planId: string; dayKey: DayKey }) {
  const data = useAppStore(s => s.data);
  if (!data) return null;
  const exercises = data.plans[planId]?.days[dayKey]?.exercises ?? [];
  const groups = [...new Set(exercises.map(e => groupOf(e.name, data.settings.customExercises)).filter((g): g is string => !!g))];
  const now = new Date();
  const tip = recoveryTip(muscleRecovery(data, now), groups, now);
  return tip ? <p data-testid="dica-recuperacao" className="mt-2 rounded-xl bg-warning/10 px-3 py-2 text-sm text-ink">{tip}</p> : null;
}
