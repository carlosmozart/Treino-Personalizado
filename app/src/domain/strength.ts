// Força: 1RM estimado (M3) e recordes por 1RM, carga e volume (M4).
// O recorde antigo era "maior carga": 100 kg × 1 vencia 95 kg × 8, que é uma série mais forte.
import type { Workout, WorkoutEntry, WorkoutSet } from './model';
import { isAssisted } from './assisted';
import { cameBefore, entryVolume, sessionsOf, straightSets, workSets } from './workouts';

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
  // B4: por tempo, `reps` são segundos
  if (entry.mode !== 'reps' || isAssisted(entry.name)) return null;
  let best: { value: number; set: WorkoutSet } | null = null;
  for (const set of straightSets(entry)) {
    const v = e1rm(set.weight, set.reps);
    if (v !== null && (!best || v > best.value)) best = { value: v, set };
  }
  return best;
}

export type RecordKind = 'e1rm' | 'weight' | 'volume';

/** As marcas de uma sessão. T11: a ajuda do assistido não é carga; M49: drop-set e rest-pause só contam no volume. */
interface Marks { e1rm: number; weight: number; volume: number }
const marksOf = (entry: WorkoutEntry): Marks => ({
  e1rm: bestE1rm(entry)?.value ?? 0,
  weight: isAssisted(entry.name) ? 0 : Math.max(0, ...straightSets(entry).map(s => s.weight)),
  volume: entryVolume(entry)
});
const NONE: Marks = { e1rm: 0, weight: 0, volume: 0 };
const higher = (a: Marks, b: Marks): Marks => ({ e1rm: Math.max(a.e1rm, b.e1rm), weight: Math.max(a.weight, b.weight), volume: Math.max(a.volume, b.volume) });
/** Sem marca anterior, não há recorde. */
const beaten = (now: Marks, before: Marks): RecordKind[] => (['e1rm', 'weight', 'volume'] as const).filter(k => before[k] > 0 && now[k] > before[k]);
const counts = (entry: WorkoutEntry) => entry.mode !== 'cardio' && workSets(entry).length > 0;

/**
 * Recordes da entrada frente às sessões ANTERIORES do mesmo tipo (`cameBefore`: por data e, no mesmo
 * dia, pela hora; a primeira não conta; treino lançado depois com data antiga só compete com o que
 * veio antes dele). Para muitos treinos de uma vez, use `recordIndex`.
 */
export function recordKinds(workouts: readonly Workout[], workout: Workout, entry: WorkoutEntry): RecordKind[] {
  if (!counts(entry)) return [];
  const best = sessionsOf(workouts, entry.key).filter(s => s.entry.mode === entry.mode && cameBefore(s.workout, workout))
    .reduce((m, s) => higher(m, marksOf(s.entry)), NONE);
  return beaten(marksOf(entry), best);
}

/**
 * KT08: os recordes de todo o histórico numa passada só, com a melhor marca acumulada em ordem de
 * data. Dá o mesmo que `recordKinds` em cada entrada. É refeito a cada chamada: nada fica guardado, e
 * uma correção num treino antigo nunca deixa um resultado velho.
 */
export function recordIndex(workouts: readonly Workout[]): (workout: Workout, entry: WorkoutEntry) => RecordKind[] {
  const groups = new Map<string, { workout: Workout; entry: WorkoutEntry; marks: Marks }[]>();
  for (const workout of workouts) for (const entry of workout.entries) {
    if (!counts(entry)) continue;
    const id = `${entry.mode}|${entry.key}`;
    const list = groups.get(id);
    const item = { workout, entry, marks: marksOf(entry) };
    if (list) list.push(item); else groups.set(id, [item]);
  }
  const found = new Map<Workout, Map<WorkoutEntry, RecordKind[]>>();
  for (const list of groups.values()) {
    list.sort((a, b) => (a.workout.date < b.workout.date ? -1 : a.workout.date > b.workout.date ? 1 : 0));
    let best = NONE;
    for (let i = 0; i < list.length;) {
      let end = i;
      while (end < list.length && list[end]!.workout.date === list[i]!.workout.date) end++;
      const day = list.slice(i, end);
      for (const s of day) {
        const before = day.reduce((m, o) => (cameBefore(o.workout, s.workout) ? higher(m, o.marks) : m), best);
        const kinds = beaten(s.marks, before);
        if (!kinds.length) continue;
        const of = found.get(s.workout) ?? new Map<WorkoutEntry, RecordKind[]>();
        of.set(s.entry, kinds);
        found.set(s.workout, of);
      }
      best = day.reduce((m, s) => higher(m, s.marks), best);
      i = end;
    }
  }
  return (workout, entry) => found.get(workout)?.get(entry) ?? [];
}

export const RECORD_LABEL: Record<RecordKind, string> = { e1rm: '1RM', weight: 'Carga', volume: 'Volume' };
