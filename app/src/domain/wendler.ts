// Y36: 5/3/1 no exercício do plano. A pessoa guarda a carga máxima de treino (TM, uns 90% do 1RM) e
// o treino abre com as três séries da semana do ciclo, calculadas dela; a última é "até onde der"
// (a série + do método, marcada como a falha do plano, Y34). O ciclo tem 4 semanas: 5s, 3s, 5/3/1 e
// deload; a semana anda a cada treino feito do exercício desde que a TM foi definida.
import type { PlanExercise, Workout } from './model';
import type { SessionSet } from './session-types';
import { bestE1rm } from './strength';
import { normalizeExerciseName } from './text';

export interface WendlerWeek { label: string; sets: { pct: number; reps: number }[]; deload: boolean }

export const WENDLER_WEEKS: readonly WendlerWeek[] = [
  { label: '5/5/5+', sets: [{ pct: 65, reps: 5 }, { pct: 75, reps: 5 }, { pct: 85, reps: 5 }], deload: false },
  { label: '3/3/3+', sets: [{ pct: 70, reps: 3 }, { pct: 80, reps: 3 }, { pct: 90, reps: 3 }], deload: false },
  { label: '5/3/1+', sets: [{ pct: 75, reps: 5 }, { pct: 85, reps: 3 }, { pct: 95, reps: 1 }], deload: false },
  { label: 'deload', sets: [{ pct: 40, reps: 5 }, { pct: 50, reps: 5 }, { pct: 60, reps: 5 }], deload: true }
];

/** Treinos do exercício feitos desde `since` e antes de `date`. */
function doneSince(workouts: readonly Workout[], key: string, since: string, date: string): number {
  let n = 0;
  for (const w of workouts) {
    if (w.date < since || w.date >= date) continue;
    if (w.entries.some(e => e.key === key && e.sets.some(s => s.kind === 'work'))) n++;
  }
  return n;
}

/** Em que semana (1 a 4) e ciclo (0, 1…) o exercício está na data. */
export function wendlerPosition(workouts: readonly Workout[], name: string, since: string, date: string): { week: number; cycle: number } {
  const n = doneSince(workouts, normalizeExerciseName(name), since, date);
  return { week: (n % 4) + 1, cycle: Math.floor(n / 4) };
}

const roundTo = (kg: number, step: number) => Math.max(0, Math.round(Math.round(kg / step) * step * 100) / 100);

/** As séries da semana a partir da TM, arredondadas no passo de carga; a última é a "+". */
export function wendlerSets(tm: number, week: number, step = 2.5): SessionSet[] {
  const w = WENDLER_WEEKS[(week - 1) % 4]!;
  return w.sets.map((s, i) => ({
    reps: s.reps, weight: roundTo((tm * s.pct) / 100, step), kind: 'work' as const, done: false,
    ...(i === w.sets.length - 1 && !w.deload ? { failure: true as const, amrap: true as const } : {})
  }));
}

/** "65% × 5, 75% × 5, 85% × 5+" */
export function weekText(week: number): string {
  const w = WENDLER_WEEKS[(week - 1) % 4]!;
  return w.sets.map((s, i) => `${s.pct}% × ${s.reps}${i === w.sets.length - 1 && !w.deload ? '+' : ''}`).join(', ');
}

/** Pernas e terra sobem 5 kg por ciclo; o resto, 2,5 kg. */
export function tmStep(name: string): number {
  return /agachamento|terra|leg press|stiff|hack/.test(normalizeExerciseName(name)) ? 5 : 2.5;
}

/** TM sugerida ao ligar o 5/3/1: 90% do melhor 1RM estimado; sem histórico, a carga do plano. */
export function suggestTm(workouts: readonly Workout[], ex: Pick<PlanExercise, 'name' | 'weight'>): number {
  const key = normalizeExerciseName(ex.name);
  let best = 0;
  for (const w of workouts) for (const e of w.entries) if (e.key === key) best = Math.max(best, bestE1rm(e)?.value ?? 0);
  const base = best > 0 ? best * 0.9 : ex.weight;
  return roundTo(base, 2.5);
}
