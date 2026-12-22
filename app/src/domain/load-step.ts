// Y63: de quanto em quanto a carga sobe em cada exercício (a máquina de 5 em 5, a polia de 2,5 em
// 2,5). O valor é do exercício, não do plano: vale em todos os planos, no treino livre e na troca.
import type { PlanExercise, Settings } from './model';
import { normalizeExerciseName } from './text';

/** Os passos prontos; qualquer outro até MAX_STEP pode ser digitado. */
export const STEP_OPTIONS = [1, 1.25, 2.5, 5, 10] as const;
export const MAX_STEP = 50;

export const validStep = (n: number | undefined): n is number => typeof n === 'number' && n > 0 && n <= MAX_STEP;

/** O passo escolhido para o exercício; sem escolha (Auto), `undefined`. */
export function loadStep(name: string, plan: Pick<PlanExercise, 'increment'> | null | undefined, settings: Pick<Settings, 'exerciseSteps'>): number | undefined {
  const own = settings.exerciseSteps?.[normalizeExerciseName(name)];
  if (validStep(own)) return own;
  return plan?.increment && plan.increment > 0 ? plan.increment : undefined;
}

/** Os botões de carga do treino: dois passos e um passo, para baixo e para cima. */
export function stepButtons(step: number): number[] {
  const two = Math.round(step * 200) / 100;
  return [-two, -step, step, two];
}
