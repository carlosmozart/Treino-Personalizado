// Y36: 5/3/1 no exercício do plano. A pessoa guarda a carga máxima de treino (TM, uns 90% do 1RM) e
// o treino abre com as três séries da semana do ciclo, calculadas dela; a última é "até onde der"
// (a série + do método, marcada como a falha do plano, Y34). O ciclo tem 4 semanas: 5s, 3s, 5/3/1 e
// deload. KT07: o ciclo é desta posição do plano e anda um treino por vez (regras em `wendlerPosition`).
import { isAssisted } from './assisted';
import type { DayKey } from './ai-plan';
import { isDeloadDate } from './deload';
import { loadStep } from './load-step';
import type { AppData, Plan, PlanExercise, Workout, WorkoutEntry } from './model';
import type { SessionSet } from './session-types';
import { bestE1rm } from './strength';
import { ownedLoads, snapStack } from './stack';
import { normalizeExerciseName } from './text';
import { sessionsOf, straightSets } from './workouts';

export interface WendlerWeek { label: string; sets: { pct: number; reps: number }[]; deload: boolean }

export const WENDLER_WEEKS: readonly WendlerWeek[] = [
  { label: '5/5/5+', sets: [{ pct: 65, reps: 5 }, { pct: 75, reps: 5 }, { pct: 85, reps: 5 }], deload: false },
  { label: '3/3/3+', sets: [{ pct: 70, reps: 3 }, { pct: 80, reps: 3 }, { pct: 90, reps: 3 }], deload: false },
  { label: '5/3/1+', sets: [{ pct: 75, reps: 5 }, { pct: 85, reps: 3 }, { pct: 95, reps: 1 }], deload: false },
  { label: 'deload', sets: [{ pct: 40, reps: 5 }, { pct: 50, reps: 5 }, { pct: 60, reps: 5 }], deload: true }
];

/** O exercício segue o 5/3/1 (com a TM ou ainda esperando por ela). */
export const uses531 = (ex: Pick<PlanExercise, 'name' | 'tm' | 'wendler'>): boolean => !isAssisted(ex.name) && (!!ex.tm || ex.wendler === true);

/** O registro é desta posição do plano: mesmo exercício, no lugar dele (ou no antigo, se mudou de dia). */
function isHere(w: Workout, e: WorkoutEntry, plan: Plan, day: DayKey, ex: PlanExercise): boolean {
  if (e.added || (e.slotPlan ?? w.planId) !== plan.id) return false;
  const from = e.slotDay ?? w.dayKey;
  if (!e.slot) return from === day;
  const there = from && plan.days[from].exercises.some(p => p.id === e.slot);
  return e.slot === ex.id && (from === day || !there);
}

/**
 * Em que treino do ciclo (`week`, 1 a 4) e ciclo (0, 1…) esta posição está na data. Anda com cada
 * treino, desde a TM, que fez as três séries dela. Não andam: outro plano ou outra posição, treino
 * livre, exercício trocado, só aquecimento, dia leve e deload de fora. A quarta etapa já é o deload
 * do método: feita na semana marcada como deload, vale.
 */
export function wendlerPosition(workouts: readonly Workout[], plan: Plan, day: DayKey, ex: PlanExercise, date: string): { week: number; cycle: number } {
  const since = ex.tmSince ?? '0000-00-00';
  let n = 0;
  let last = '';
  for (const { workout: w, entry } of sessionsOf(workouts, normalizeExerciseName(ex.name))) {
    if (w.date < since || w.date >= date || w.id === last || entry.mode !== 'reps' || w.light) continue;
    if (w.deload && n % 4 !== 3) continue;
    if (!isHere(w, entry, plan, day, ex) || straightSets(entry).length < 3) continue;
    n++;
    last = w.id;
  }
  return { week: (n % 4) + 1, cycle: Math.floor(n / 4) };
}

/** O treino do ciclo nesta data: a prévia do Plano e o começo do treino usam a mesma conta. */
export function wendlerToday(data: AppData, plan: Plan | null, day: DayKey, ex: PlanExercise, date: string) {
  const pos = plan ? wendlerPosition(data.workouts, plan, day, ex, date) : { week: 1, cycle: 0 };
  const sets = wendlerSets(ex.tm ?? 0, pos.week, loadStep(ex.name, ex, data.settings), ownedLoads(ex.name, ex.stack, data.settings.dumbbells)?.stack);
  const skips = isDeloadDate(data, date) && pos.week !== 4;
  return { ...pos, sets, reason: `5/3/1 · treino ${pos.week} de 4 do ciclo (${weekText(pos.week)}) · TM ${String(ex.tm ?? 0).replace('.', ',')} kg${pos.cycle ? ` · ciclo ${pos.cycle + 1}` : ''}${skips ? ' · semana de deload: não conta para o ciclo' : ''}` };
}

const roundTo = (kg: number, step: number) => Math.max(0, Math.round(Math.round(kg / step) * step * 100) / 100);

/** As séries da semana a partir da TM, arredondadas no passo de carga (e no pino que existe); a última é a "+". */
export function wendlerSets(tm: number, week: number, step = 2.5, stack?: readonly number[]): SessionSet[] {
  const w = WENDLER_WEEKS[(week - 1) % 4]!;
  return w.sets.map((s, i) => ({
    reps: s.reps, weight: snapStack(stack?.length ? (tm * s.pct) / 100 : roundTo((tm * s.pct) / 100, step), stack, 'near'), kind: 'work' as const, done: false,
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

/** TM sugerida ao ligar o 5/3/1: 90% do melhor 1RM estimado; sem histórico, a carga do plano; sem nenhum dos dois, 0. */
export function suggestTm(workouts: readonly Workout[], ex: Pick<PlanExercise, 'name' | 'weight'>): number {
  if (isAssisted(ex.name)) return 0;
  const key = normalizeExerciseName(ex.name);
  let best = 0;
  for (const w of workouts) for (const e of w.entries) if (e.key === key) best = Math.max(best, bestE1rm(e)?.value ?? 0);
  const base = best > 0 ? best * 0.9 : ex.weight;
  return roundTo(base, 2.5);
}
