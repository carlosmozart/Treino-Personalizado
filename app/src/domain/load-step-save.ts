// Y63: grava o passo de carga do exercício (ver load-step.ts).
import { updateSettings, type ActionResult } from './actions';
import { validStep } from './load-step';
import type { AppData, PlanExercise } from './model';
import { editPlan } from './plan-edit';
import { normalizeExerciseName } from './text';

/** Guarda o passo do exercício (`null` = Auto) e acerta os planos que o usam. */
export function setLoadStep(data: AppData, name: string, step: number | null, now: Date): ActionResult {
  const key = normalizeExerciseName(name);
  if (!key || (step !== null && !validStep(step))) return { data, events: [] };
  const value = step === null ? 0 : Math.round(step * 100) / 100;
  const { [key]: _old, ...rest } = data.settings.exerciseSteps ?? {};
  let next = updateSettings(data, { exerciseSteps: value ? { ...rest, [key]: value } : rest }, now).data;
  for (const [id, plan] of Object.entries(data.plans)) {
    const uses = (e: PlanExercise) => normalizeExerciseName(e.name) === key && (e.increment ?? 0) !== value;
    if (!Object.values(plan.days).some(d => d.exercises.some(uses))) continue;
    next = editPlan(next, id, p => ({
      ...p,
      days: Object.fromEntries(Object.entries(p.days).map(([k, d]) => [k, { ...d, exercises: d.exercises.map(e => (uses(e) ? { ...e, increment: value } : e)) }])) as typeof p.days
    }), now).data;
  }
  return { data: next, events: [] };
}
