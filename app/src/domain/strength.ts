// Força: 1RM estimado (M3) e recordes por 1RM, carga e volume (M4).
// O recorde antigo era "maior carga": 100 kg × 1 vencia 95 kg × 8, que é uma série mais forte.
import type { Workout, WorkoutEntry, WorkoutSet } from './model';
import { isAssisted } from './assisted';
import { entryVolume, sessionsOf, straightSets, workSets } from './workouts';

/** Acima disso a estimativa fica pouco confiável e não é usada. */
export const MAX_E1RM_REPS = 12;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 1RM estimado pela fórmula de Epley; 1 repetição é a própria carga. Null acima de 12 reps. */
export function e1rm(weight: number, reps: number): number | null {
  if (!(weight > 0) || !(reps >= 1) || reps > MAX_E1RM_REPS) return null;
  return reps === 1 ? weight : round1(weight * (1 + reps / 30));
}

/**
 * Y39: a faixa do 1RM estimado: o menor e o maior valor entre fórmulas conhecidas (Epley, Brzycki,
 * Lander, Lombardi, Mayhew, O'Conner e Wathan), para mostrar o quanto elas discordam nessas
 * repetições. Uma série de 1 é uma medida, não uma estimativa: sem faixa. Null acima de 12 reps.
 */
export function e1rmRange(weight: number, reps: number): { low: number; high: number } | null {
  if (!(weight > 0) || !(reps >= 2) || reps > MAX_E1RM_REPS) return null;
  const r = reps, w = weight;
  const all = [
    w * (1 + r / 30),
    w * 36 / (37 - r),
    (100 * w) / (101.3 - 2.67123 * r),
    w * r ** 0.1,
    (100 * w) / (52.2 + 41.9 * Math.exp(-0.055 * r)),
    w * (1 + 0.025 * r),
    (100 * w) / (48.8 + 53.8 * Math.exp(-0.075 * r))
  ];
  const low = round1(Math.min(...all)), high = round1(Math.max(...all));
  return high - low >= 0.1 ? { low, high } : null;
}

/** Carga equivalente para outro número de repetições (calculadora). */
export function weightForReps(oneRm: number, reps: number): number {
  return reps <= 1 ? oneRm : round1(oneRm / (1 + reps / 30));
}

export function bestE1rm(entry: WorkoutEntry): { value: number; set: WorkoutSet } | null {
  // T11: com ajuda, a carga não é força
  if (isAssisted(entry.name)) return null;
  let best: { value: number; set: WorkoutSet } | null = null;
  for (const set of straightSets(entry)) {
    const v = e1rm(set.weight, set.reps);
    if (v !== null && (!best || v > best.value)) best = { value: v, set };
  }
  return best;
}

export type RecordKind = 'e1rm' | 'weight' | 'volume';

const maxWeight = (entry: WorkoutEntry) => Math.max(0, ...workSets(entry).map(s => s.weight));

/**
 * Recordes da entrada frente às sessões ANTERIORES (por data; a primeira não conta; treino
 * lançado depois com data antiga só compete com o que veio antes dele).
 */
export function recordKinds(workouts: readonly Workout[], workout: Workout, entry: WorkoutEntry): RecordKind[] {
  if (entry.mode === 'cardio' || !workSets(entry).length) return [];
  const previous = sessionsOf(workouts, entry.key).filter(s => s.workout.date < workout.date && s.workout.id !== workout.id);
  if (!previous.length) return [];
  const prevE1rm = Math.max(0, ...previous.map(s => bestE1rm(s.entry)?.value ?? 0));
  const prevWeight = Math.max(0, ...previous.map(s => maxWeight(s.entry)));
  const prevVolume = Math.max(0, ...previous.map(s => entryVolume(s.entry)));
  const kinds: RecordKind[] = [];
  const cur = bestE1rm(entry)?.value ?? 0;
  if (cur > prevE1rm && prevE1rm > 0) kinds.push('e1rm');
  if (maxWeight(entry) > prevWeight && prevWeight > 0) kinds.push('weight');
  if (entryVolume(entry) > prevVolume && prevVolume > 0) kinds.push('volume');
  return kinds;
}

export const RECORD_LABEL: Record<RecordKind, string> = { e1rm: '1RM', weight: 'Carga', volume: 'Volume' };
