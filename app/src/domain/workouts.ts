// Leituras derivadas dos treinos. Nada daqui é gravado: corrigir um treino corrige tudo.
import { cardioKind, cardioMet, kcal, strengthMet, type LoggedSet } from './calories';
import type { AppData, ExerciseMode, Workout, WorkoutEntry, WorkoutSet } from './model';
import { isAssisted } from './assisted';
import { beats } from './load';
import { progressionWorkouts } from './deload';
import { compareSet } from './set-compare';
import type { DateKey } from './dates';
import { normalizeExerciseName } from './text';

/**
 * V14: minutos do exercício no treino, da primeira à última série marcada (mais uma série). Null
 * sem pelo menos duas séries com a hora gravada.
 */
export function entryMinutes(entry: WorkoutEntry): number | null {
  const times = entry.sets.map(s => (s.at ? Date.parse(s.at) : NaN)).filter(Number.isFinite).sort((a, b) => a - b);
  if (times.length < 2) return null;
  return Math.max(1, Math.round((times[times.length - 1]! - times[0]!) / 60000 + 1));
}

/** W19: cardio com nível de resistência (bicicleta, remo, elíptico, escada). */
export const hasCardioLevel = (name: string) => /bicicleta|bike|ergometr|spinning|remo|eliptic|transport|escada|stair|simulador/i.test(name.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));

/** Segundos médios de execução de uma série, para estimar a duração quando o cronômetro falha. */
export const SECONDS_PER_SET = 45;

/** Séries que contam para volume, recordes e progressão (aquecimento fica de fora). */
export function workSets(entry: WorkoutEntry): WorkoutSet[] {
  return entry.sets.filter(s => s.kind === 'work');
}

/** M49: as séries de trabalho sem drop-set nem rest-pause (recordes, 1RM e progressão). */
export function straightSets(entry: WorkoutEntry): WorkoutSet[] {
  return entry.sets.filter(s => s.kind === 'work' && !s.technique);
}

/**
 * Como contar o volume que aparece na tela (Perfil → Treino). Recordes, progressão, conquistas e o
 * modo RPG continuam só com as séries de trabalho e a carga anotada.
 */
export interface VolumeOptions {
  /** T22: o aquecimento entra na soma. */
  warmup?: boolean;
  /** V13: peso do corpo naquela data, somado à carga na barra fixa e nas paralelas. */
  bodyAt?: (date: DateKey) => number | null;
}

/** V13: exercícios em que o corpo é a carga (a anotada é o lastro). Graviton e assistidos ficam de fora. */
export function liftsBodyweight(name: string): boolean {
  const n = normalizeExerciseName(name);
  if (/assistid|graviton|maquina|australian|invertid/.test(n)) return false;
  return /barra fixa|paralela|mergulho|\bchin ?up\b|\bpull ?up\b|\bdips?\b/.test(n);
}

/** Peso do corpo numa data: a última pesagem até ela, senão a primeira depois, senão o do perfil. */
export function bodyWeightAt(profile: Pick<AppData['profile'], 'weighIns' | 'weightKg'>, date: DateKey): number | null {
  let before: number | null = null, after: number | null = null;
  for (const w of profile.weighIns) {
    if (w.date <= date) before = w.weight;
    else if (after === null) after = w.weight;
  }
  return before ?? after ?? profile.weightKg ?? null;
}

/** As opções de volume escolhidas em Perfil; sem nenhuma, `undefined` (a conta de sempre). */
export function volumeOptions(data: { settings?: Pick<AppData['settings'], 'volumeWarmup' | 'volumeBodyweight'>; profile?: Pick<AppData['profile'], 'weighIns' | 'weightKg'> } | null | undefined): VolumeOptions | undefined {
  const s = data?.settings;
  if (!s?.volumeWarmup && !s?.volumeBodyweight) return undefined;
  const profile = data?.profile;
  // as pesagens ficam em ordem de data
  const sorted = profile ? { weightKg: profile.weightKg, weighIns: [...profile.weighIns].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) } : null;
  return {
    ...(s.volumeWarmup ? { warmup: true } : {}),
    ...(s.volumeBodyweight && sorted ? { bodyAt: (date: DateKey) => bodyWeightAt(sorted, date) } : {})
  };
}

/** KT08: o que entra na soma, em palavras, com o aviso de quando o peso do corpo é suposto. */
export function volumeBasis(data: Pick<AppData, 'settings' | 'profile' | 'workouts'>): string {
  const s = data.settings;
  const base = `Carga anotada × repetições das séries de trabalho${s.volumeWarmup ? ' e de aquecimento' : ''}${s.volumeBodyweight ? ', mais o peso do corpo na barra fixa e nas paralelas' : ''}. Por lado conta os dois lados; com dois halteres, vale o peso que você anotou.`;
  if (!s.volumeBodyweight) return base;
  const first = data.profile.weighIns.reduce<DateKey | null>((m, w) => (!m || w.date < m ? w.date : m), null);
  const uses = data.workouts.find(w => w.entries.some(e => e.mode === 'reps' && (liftsBodyweight(e.name) || isAssisted(e.name))));
  if (!uses) return base;
  if (!first) return data.profile.weightKg ? `${base} Sem pesagens, usa o peso do Perfil em todas as datas.` : `${base} Falta o seu peso para somar o do corpo.`;
  return uses.date < first ? `${base} Nos treinos antes da primeira pesagem (${first.slice(8)}/${first.slice(5, 7)}/${first.slice(0, 4)}), usa o peso dela.` : base;
}

/** Volume em kg (0 nas séries por tempo: segundos não são repetições, B4); por lado (M31) conta os dois lados. `date` é a do treino (para o peso do corpo). */
export function entryVolume(entry: WorkoutEntry, opts?: VolumeOptions, date?: DateKey): number {
  if (entry.mode === 'time') return 0;
  const sets = opts?.warmup ? entry.sets : workSets(entry);
  // T11: no assistido a carga é a ajuda: conta o peso do corpo menos ela (sem o peso do corpo, nada)
  if (isAssisted(entry.name)) {
    const body = opts?.bodyAt && date ? opts.bodyAt(date) ?? 0 : 0;
    return sets.reduce((total, s) => total + s.reps * Math.max(0, body - s.weight), 0) * (entry.perSide ? 2 : 1);
  }
  const body = opts?.bodyAt && date && liftsBodyweight(entry.name) ? opts.bodyAt(date) ?? 0 : 0;
  return sets.reduce((total, s) => total + s.reps * (s.weight + body), 0) * (entry.perSide ? 2 : 1);
}

export function workoutVolume(workout: Workout, opts?: VolumeOptions): number {
  return workout.entries.reduce((total, e) => total + entryVolume(e, opts, workout.date), 0);
}

/** Maior carga (no assistido, menos ajuda; por tempo, a série mais longa); empate decidido por repetições. */
export function bestSet(entry: WorkoutEntry): WorkoutSet | null {
  const sets = workSets(entry);
  if (!sets.length) return null;
  return sets.reduce((best, s) => (beats(s, best, entry) ? s : best));
}

/**
 * Resumo curto: "3x10 · 40kg", "12/10/8 · 50-40kg", "25min · 3km".
 * Registros reconstruídos do formato antigo são identificados para não fingir precisão.
 */
export function describeEntry(entry: WorkoutEntry): string {
  const kg = (n: number) => String(n).replace('.', ',');
  if (entry.mode === 'cardio') {
    const c = entry.cardio;
    return c ? `${kg(c.minutes)}min${c.km ? ` · ${kg(c.km)}km` : ''}${c.level ? ` · nível ${c.level}` : ''}` : '--';
  }
  const sets = workSets(entry);
  if (!sets.length) return '--';
  const reps = sets.map(s => s.reps);
  const weights = sets.map(s => s.weight);
  const sameReps = reps.every(r => r === reps[0]);
  const sameWeight = weights.every(w => w === weights[0]);
  const repsPart = `${sameReps ? `${sets.length}x${reps[0]}` : reps.join('/')}${entry.mode === 'time' ? 's' : ''}${entry.perSide ? ' por lado' : ''}`;
  const weightPart = sameWeight ? `${kg(weights[0]!)}kg` : `${kg(Math.max(...weights))}-${kg(Math.min(...weights))}kg`;
  const help = isAssisted(entry.name) && weights.some(w => w > 0) ? ' de ajuda' : '';
  const failure = sets.some(x => x.failure) ? ' · até a falha' : '';
  // M49
  const technique = `${sets.some(x => x.technique === 'drop') ? ' · drop-set' : ''}${sets.some(x => x.technique === 'restpause') ? ' · rest-pause' : ''}`;
  return `${repsPart} · ${weightPart}${help}${failure}${technique}${entry.aggregated ? ' (registro antigo)' : ''}`;
}

/** Sessões de um exercício (pela identidade do nome), em ordem de data, início e id. */
export function sessionsOf(workouts: readonly Workout[], key: string): { workout: Workout; entry: WorkoutEntry }[] {
  const out: { workout: Workout; entry: WorkoutEntry }[] = [];
  for (const workout of workouts) {
    for (const entry of workout.entries) if (entry.key === key) out.push({ workout, entry });
  }
  return out.sort((a, b) => (a.workout.date < b.workout.date ? -1 : a.workout.date > b.workout.date ? 1
    : (a.workout.startedAt ?? '').localeCompare(b.workout.startedAt ?? '') || (a.workout.id < b.workout.id ? -1 : a.workout.id > b.workout.id ? 1 : 0)));
}

/**
 * KT08: a ordem comum de recordes, setas e comparações: `a` veio antes de `b` se a data é anterior
 * ou, no mesmo dia, se começou antes. Sem a hora dos dois, treinos do mesmo dia não se comparam.
 */
export function cameBefore(a: Pick<Workout, 'id' | 'date' | 'startedAt'>, b: Pick<Workout, 'id' | 'date' | 'startedAt'>): boolean {
  if (a.id === b.id) return false;
  return a.date < b.date || (a.date === b.date && !!a.startedAt && !!b.startedAt && a.startedAt < b.startedAt);
}

/** Última sessão do exercício antes de uma data (exclusiva), para pré-preencher o treino; com `mode`, só as desse tipo. */
export function lastSessionBefore(workouts: readonly Workout[], key: string, date: string, mode?: ExerciseMode) {
  const before = sessionsOf(workouts, key).filter(s => s.workout.date < date && (!mode || s.entry.mode === mode));
  return before[before.length - 1] ?? null;
}

/**
 * Recorde: a melhor série supera a melhor de todas as sessões ANTERIORES (por data).
 * A primeira sessão não conta. Treinos registrados depois, com data antiga, não ganham
 * recorde sobre treinos que vieram depois deles.
 */
export function isPersonalRecord(workouts: readonly Workout[], workout: Workout, entry: WorkoutEntry): boolean {
  const current = bestSet(entry);
  if (!current) return false;
  let previousBest: WorkoutSet | null = null;
  for (const s of sessionsOf(workouts, entry.key)) {
    if (!cameBefore(s.workout, workout)) continue;
    const b = bestSet(s.entry);
    if (b && (!previousBest || beats(b, previousBest, entry))) previousBest = b;
  }
  if (!previousBest) return false;
  return beats(current, previousBest, entry);
}

/** Duração mínima plausível: séries × (execução + descanso). */
export function estimatedStrengthMinutes(workout: Workout, restSeconds: number): number {
  const sets = workout.entries.filter(e => e.mode !== 'cardio').reduce((n, e) => n + e.sets.length, 0);
  // zero é uma escolha (sem descanso), não falta de resposta
  return (sets * (SECONDS_PER_SET + (restSeconds ?? 90))) / 60;
}

export interface WorkoutCalories {
  kcal: number;
  /** Sempre uma estimativa (MET × peso × tempo). false aqui quando também a duração da força foi a estimada (cronômetro ausente ou muito abaixo do plausível). */
  measured: boolean;
  /** Minutos de força efetivamente usados no cálculo, para a interface mostrar "~30 min (estimado)" (O4). */
  strengthMinutes: number;
}

export function workoutCalories(workout: Workout, bodyWeightKg: number, restSeconds: number): WorkoutCalories | null {
  if (!bodyWeightKg || !workout.entries.length) return null;
  let total = 0;
  let cardioMinutes = 0;
  for (const e of workout.entries) {
    if (e.mode !== 'cardio' || !e.cardio) continue;
    cardioMinutes += e.cardio.minutes;
    total += kcal(cardioMet(cardioKind(e.name), e.cardio.minutes, e.cardio.km ?? 0), bodyWeightKg, e.cardio.minutes);
  }
  const estimated = estimatedStrengthMinutes(workout, restSeconds);
  let minutes = workout.durationMin ? Math.max(0, workout.durationMin - cardioMinutes) : estimated;
  let measured = !!workout.durationMin;
  // Cronômetro que só começou no fim registra 2 min para uma hora de treino: abaixo de metade
  // do mínimo físico, vale a estimativa.
  if (measured && estimated > 0 && minutes < estimated * 0.5) { minutes = estimated; measured = false; }
  // KT05: a ajuda não é carga levantada
  const sets: LoggedSet[] = workout.entries.filter(e => e.mode !== 'cardio').flatMap(e => (isAssisted(e.name) ? workSets(e).map(s => ({ ...s, weight: 0 })) : workSets(e)));
  if (sets.length) total += kcal(strengthMet(sets, bodyWeightKg, minutes), bodyWeightKg, minutes);
  // só cardio: o tempo é o que a pessoa anotou, e não há força para estimar
  else { minutes = 0; measured = true; }
  if (total <= 0) return null;
  return { kcal: Math.round(total), measured, strengthMinutes: Math.round(minutes) };
}

export interface ExerciseSummary { key: string; name: string; sessions: number; lastDate: string }

/** Exercícios já registrados, do mais recente para o mais antigo. */
export function exercisesInHistory(workouts: readonly Workout[]): ExerciseSummary[] {
  const map = new Map<string, ExerciseSummary>();
  for (const w of workouts) {
    for (const e of w.entries) {
      const cur = map.get(e.key);
      if (!cur) map.set(e.key, { key: e.key, name: e.name, sessions: 1, lastDate: w.date });
      else {
        cur.sessions++;
        if (w.date >= cur.lastDate) { cur.lastDate = w.date; cur.name = e.name; }
      }
    }
  }
  return [...map.values()].sort((a, b) => (a.lastDate < b.lastDate ? 1 : a.lastDate > b.lastDate ? -1 : a.name.localeCompare(b.name)));
}

export interface ProgressPoint { date: string; workoutId: string; value: number; label: string; volume: number }

/**
 * Evolução de um exercício: melhor carga por sessão (força) ou minutos (cardio). Valor 0 fica
 * de fora do gráfico (sessão sem carga, ex.: peso do corpo).
 */
export function exerciseProgress(workouts: readonly Workout[], key: string): ProgressPoint[] {
  return sessionsOf(workouts, key).map(({ workout, entry }) => {
    const best = bestSet(entry);
    const value = entry.mode === 'cardio' ? entry.cardio?.minutes ?? 0 : best?.weight ?? 0;
    return { date: workout.date, workoutId: workout.id, value, label: describeEntry(entry), volume: Math.round(entryVolume(entry)) };
  });
}

/**
 * Carga provavelmente digitada errada (um dígito a mais): bem acima do melhor registro, ou
 * absurda sem histórico. Devolve o melhor registro e, quando faz sentido, a carga ÷ 10.
 * Progressão ousada (40 → 85 kg) passa; 600 no lugar de 60 não.
 */
export function suspiciousWeight(workouts: readonly Workout[], key: string, weight: number): { max: number; suggestion: number | null } | null {
  if (!(weight > 0)) return null;
  let max = 0;
  for (const { entry } of sessionsOf(workouts, key)) for (const s of workSets(entry)) if (s.weight > max) max = s.weight;
  const divided = weight >= 100 ? Math.round(weight * 10) / 100 : null;
  if (max > 0) {
    if (weight <= max * 2.5) return null;
    const plausible = divided !== null && divided <= max * 2.5 && divided > max * 0.3;
    return { max, suggestion: plausible ? divided : null };
  }
  return weight > 500 ? { max: 0, suggestion: divided } : null;
}

export type Trend = 'up' | 'same' | 'down' | 'first';

/**
 * S4: melhor série deste treino contra a da última vez (pela ordem de `cameBefore`): carga primeiro, depois
 * repetições. No assistido, a mesma regra da seta de cada série. Cardio e registros sem séries ficam
 * de fora. B1: um treino normal se compara com o último normal (o dia leve só vale se não houver outro).
 */
export function compareWithLast(workouts: readonly Workout[], workout: Workout, entry: WorkoutEntry): { trend: Trend; before: WorkoutSet | null } | null {
  const now = bestSet(entry);
  if (!now) return null;
  const earlier = sessionsOf(workouts, entry.key).filter(s => s.entry.mode === entry.mode && cameBefore(s.workout, workout));
  const last = (workout.light || workout.deload ? undefined : earlier.filter(s => progressionWorkouts([s.workout]).length).at(-1)) ?? earlier.at(-1);
  const before = last ? bestSet(last.entry) : null;
  if (!before) return { trend: 'first', before: null };
  if (entry.mode === 'time' || isAssisted(entry.name)) return { trend: compareSet(before, now, entry.mode, isAssisted(entry.name)) ?? 'same', before };
  const diff = now.weight !== before.weight ? now.weight - before.weight : now.reps - before.reps;
  return { trend: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same', before };
}
