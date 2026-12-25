// Y2: registrar um treino passado digitando, um exercício por linha ("Supino reto 3x10 60").
// O app mostra o que entendeu de cada linha antes de salvar; linha que não entendeu diz o que falta.
import { isCardioName } from '../data/exercise-library';
import { toDateKey, type DateKey } from './dates';
import { isDeloadDate } from './deload';
import type { ActionResult } from './actions';
import type { AppData, SetKind, Workout, WorkoutEntry, WorkoutSet } from './model';
import { grantCheckin, type RewardEvent } from './rewards';
import { searchNames } from './search';
import { key, touch } from './sync';
import { normalizeExerciseName } from './text';

/** Os nomes que o app conhece: a biblioteca, os próprios e os do histórico (ver useSearchPool). */
export interface NamePool {
  names: readonly string[];
  done?: ReadonlySet<string>;
  aliases?: Readonly<Record<string, readonly string[]>>;
}

export interface TypedLine {
  text: string;
  /** O nome como foi digitado (sem os números). */
  typed: string;
  /** Ausente = a linha não foi entendida (ver `problem`). */
  entry?: WorkoutEntry;
  /** O nome achado na biblioteca ou no histórico; `false` = exercício novo, fica como digitado. */
  matched: boolean;
  problem?: string;
}

const NUM = String.raw`\d+(?:[.,]\d+)?`;
const LIST = (item: string) => String.raw`${item}(?:\s*[/-]\s*${item})*`;
const num = (s: string) => Number(s.replace(',', '.'));
const list = (s: string) => s.split(/\s*[/-]\s*/).map(num);
const round = (n: number, step = 0.25) => Math.round(n / step) * step;

interface Pieces {
  sets?: number;
  reps?: number[];
  /** Repetições em segundos (prancha, isometria). */
  timed?: boolean;
  weights?: number[];
  bodyweight?: boolean;
  minutes?: number;
  seconds?: number;
  km?: number;
  bare: number[];
  warmup?: boolean;
  perSide?: boolean;
  name: string;
}

/** Tira os números conhecidos da linha; o que sobra é o nome. */
function pieces(line: string): Pieces {
  let s = ` ${line} `;
  const p: Pieces = { bare: [], name: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    s = s.replace(re, (...args: unknown[]) => { fn(args.slice(0, -2) as unknown as RegExpMatchArray); return ' '; });
  };
  take(/\b(?:aquecimento|aquec|aq)\b\.?/gi, () => { p.warmup = true; });
  take(/\b(?:por|cada)\s+lado\b/gi, () => { p.perSide = true; });
  take(/\b(?:pc|peso do corpo|peso corporal|sem peso|sem carga)\b/gi, () => { p.bodyweight = true; });
  // 3x10x60
  take(new RegExp(String.raw`(\d+)\s*[x×]\s*(\d+)\s*[x×]\s*(${NUM})\s*(?:kg|quilos?)?(?![\w.,])`, 'gi'), m => {
    p.sets = Number(m[1]); p.reps = [Number(m[2])]; p.weights = [num(m[3]!)];
  });
  // 3 séries de 10
  take(new RegExp(String.raw`(\d+)\s*s[ée]ries?\s*(?:de\s*)?(${LIST(String.raw`\d+`)})\s*(?:reps?\b|repeti[çc](?:ão|ões|oes)\b)?`, 'gi'), m => {
    p.sets ??= Number(m[1]); p.reps ??= list(m[2]!);
  });
  // 3x10, 3x10-8-6, 3x45s, 3x1min
  take(new RegExp(String.raw`(\d+)\s*[x×]\s*(${LIST(String.raw`\d+`)})\s*(s|seg|segundos?|min|minutos?)?(?![\w.,])`, 'gi'), m => {
    if (p.sets !== undefined) return;
    p.sets = Number(m[1]);
    const unit = (m[3] ?? '').toLowerCase();
    const factor = unit.startsWith('min') ? 60 : 1;
    p.reps = list(m[2]!).map(r => r * factor);
    if (unit) p.timed = true;
  });
  // carga com unidade: 60kg, 60/70/80 kg
  take(new RegExp(String.raw`(?:@|\bcom\b|\bde\b)?\s*(${LIST(NUM)})\s*(?:kg|kgs|quilos?)(?![\w])`, 'gi'), m => { p.weights ??= list(m[1]!); });
  // cardio e tempo sem séries
  take(new RegExp(String.raw`(${NUM})\s*km\b`, 'gi'), m => { p.km = num(m[1]!); });
  take(new RegExp(String.raw`(${NUM})\s*(?:h|horas?)\b`, 'gi'), m => { p.minutes = (p.minutes ?? 0) + num(m[1]!) * 60; });
  take(new RegExp(String.raw`(${NUM})\s*(?:min|minutos?)\b`, 'gi'), m => { p.minutes = (p.minutes ?? 0) + num(m[1]!); });
  take(new RegExp(String.raw`(\d+)\s*(?:s|seg|segundos?)\b`, 'gi'), m => { p.seconds = Number(m[1]); });
  // 10/8/6 sem o número de séries: uma série por número
  if (p.reps === undefined) take(new RegExp(String.raw`(?<![\w.,])(\d+(?:\s*/\s*\d+)+)(?![\w.,])`), m => { p.reps = list(m[1]!); });
  // o que sobrou de número: a carga (60, @60, com 60, 60/70/80)
  take(new RegExp(String.raw`(?:@|\bcom\b)?\s*(?<![\w.,])(${LIST(NUM)})(?![\w.,])`, 'gi'), m => {
    const values = list(m[1]!);
    if (p.weights === undefined && p.reps !== undefined) p.weights = values;
    else p.bare.push(...values);
  });
  p.name = s
    .replace(/\b(?:reps?|repeti[çc](?:ão|ões|oes)|s[ée]ries?|kg)\b/gi, ' ')
    .replace(/[@:;=|•·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:-\s*)+|(?:\s*-)+$/g, '')
    .replace(/\s+(?:com|de|a|e)$/i, '')
    .trim();
  return p;
}

/** O nome que o app conhece para o que foi digitado (o melhor da busca tolerante), ou o próprio digitado. */
export function resolveName(typed: string, pool: NamePool): { name: string; matched: boolean } {
  const exact = pool.names.find(n => normalizeExerciseName(n) === normalizeExerciseName(typed));
  if (exact) return { name: exact, matched: true };
  const best = searchNames(typed, pool.names, 1, pool.done, undefined, pool.aliases)[0];
  if (best) return { name: best, matched: true };
  const clean = typed.replace(/\s+/g, ' ').trim();
  return { name: clean.charAt(0).toUpperCase() + clean.slice(1), matched: false };
}

/** Repete o último valor até ter `n` (ou corta). */
const fill = (values: number[], n: number) => Array.from({ length: n }, (_, i) => values[Math.min(i, values.length - 1)]!);

/** Lê uma linha. Linha vazia ou começando com # (comentário) volta `null`. */
export function parseTypedLine(text: string, pool: NamePool): TypedLine | null {
  const line = text.trim();
  if (!line || line.startsWith('#')) return null;
  const p = pieces(line);
  const fail = (problem: string, typed = p.name): TypedLine => ({ text: line, typed, matched: false, problem });
  if (!p.name) return fail('Falta o nome do exercício.');
  const { name, matched } = resolveName(p.name, pool);
  const k = normalizeExerciseName(name);
  const base = { text: line, typed: p.name, matched };

  // cardio: o da biblioteca, ou só distância/minutos sem séries
  const cardio = isCardioName(name) || (p.reps === undefined && p.km !== undefined);
  if (cardio) {
    const minutes = Math.round(p.minutes ?? (p.seconds ? p.seconds / 60 : p.bare[0] ?? 0));
    if (!(minutes > 0)) return fail('Faltam os minutos (ex.: 30min).');
    if (minutes > 600 || (p.km ?? 0) > 300) return fail('Algum número está fora do normal.');
    const km = p.km ? Math.round(p.km * 100) / 100 : 0;
    return { ...base, entry: { key: k, name, mode: 'cardio', sets: [], cardio: { minutes, ...(km ? { km } : {}) } } };
  }

  let reps = p.reps;
  let timed = !!p.timed;
  // "Prancha 60s" ou "Prancha 1min": uma série por tempo
  if (reps === undefined && (p.seconds || p.minutes)) {
    reps = [p.seconds ?? Math.round((p.minutes ?? 0) * 60)];
    timed = true;
  }
  if (reps === undefined || !reps.length) return fail('Faltam as séries e as repetições (ex.: 3x10).');
  // "3x8-12" é uma faixa: o app não sabe quantas saíram em cada série, e adivinhar estragaria o histórico
  if (p.sets !== undefined && reps.length > 1 && reps.length !== p.sets) return fail('Diga as repetições de cada série (ex.: 3x12-10-8).');
  const count = p.sets ?? reps.length;
  // antes de montar a lista: "99999999999x10" travaria a tela enquanto a pessoa digita
  if (!(count >= 1 && count <= 20)) return fail('Algum número está fora do normal.');
  const repsOf = fill(reps, count);
  const weights = p.bodyweight || !p.weights?.length ? fill([0], count) : fill(p.weights, count);
  const maxReps = timed ? 3600 : 100;
  if (repsOf.some(r => !(r >= 1) || r > maxReps || !Number.isInteger(r)) || weights.some(w => !(w >= 0) || w > 600)) {
    return fail('Algum número está fora do normal.');
  }
  const kind: SetKind = p.warmup ? 'warmup' : 'work';
  const sets: WorkoutSet[] = repsOf.map((r, i) => ({ reps: r, weight: round(weights[i]!), kind }));
  return { ...base, entry: { key: k, name, mode: timed ? 'time' : 'reps', sets, ...(p.perSide ? { perSide: true as const } : {}) } };
}

/** Lê o texto todo, uma linha por exercício. */
export function parseTypedWorkout(text: string, pool: NamePool): TypedLine[] {
  return text.split(/\r?\n/).flatMap(l => parseTypedLine(l, pool) ?? []);
}

/** Como a prévia descreve o que foi entendido: "3 × 10 · 60 kg", "10, 8, 6 · 60 a 80 kg", "20 min · 3 km". */
export function describeTyped(e: WorkoutEntry): string {
  if (e.mode === 'cardio') return [`${e.cardio?.minutes ?? 0} min`, e.cardio?.km ? `${String(e.cardio.km).replace('.', ',')} km` : ''].filter(Boolean).join(' · ');
  const unit = e.mode === 'time' ? 's' : '';
  const reps = e.sets.map(s => s.reps);
  const same = reps.every(r => r === reps[0]);
  const repsText = same ? `${e.sets.length} × ${reps[0]}${unit}` : reps.map(r => `${r}${unit}`).join(', ');
  const ws = e.sets.map(s => s.weight);
  const lo = Math.min(...ws), hi = Math.max(...ws);
  const kg = (n: number) => String(n).replace('.', ',');
  const weight = hi === 0 ? 'sem carga' : lo === hi ? `${kg(hi)} kg` : `${kg(lo)} a ${kg(hi)} kg`;
  const tags = [e.sets[0]?.kind === 'warmup' ? 'aquecimento' : '', e.perSide ? 'por lado' : ''].filter(Boolean);
  return [repsText, weight, ...tags].join(' · ');
}

export interface TypedWorkoutInput {
  date: DateKey;
  /** "HH:MM" */
  time: string;
  minutes: number;
  title?: string;
  id: string;
}

/** O treino com as linhas entendidas; o mesmo exercício em duas linhas vira um só (aquecimento + séries). */
export function typedWorkout(lines: readonly TypedLine[], input: TypedWorkoutInput): Workout | null {
  const entries: WorkoutEntry[] = [];
  for (const l of lines) {
    if (!l.entry) continue;
    const same = entries.find(e => e.key === l.entry!.key && e.mode === l.entry!.mode);
    if (same && same.mode !== 'cardio') {
      same.sets.push(...structuredClone(l.entry.sets));
      // o aquecimento vai para a frente
      same.sets.sort((a, b) => Number(b.kind === 'warmup') - Number(a.kind === 'warmup'));
    } else entries.push(structuredClone(l.entry));
  }
  if (!entries.length) return null;
  const [h, m] = input.time.split(':').map(Number);
  const [y, mo, d] = input.date.split('-').map(Number);
  const start = new Date(y!, mo! - 1, d!, h ?? 18, m ?? 0);
  const minutes = Math.min(300, Math.max(1, Math.round(input.minutes)));
  const title = input.title?.trim();
  return {
    id: input.id, date: input.date, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + minutes * 60_000).toISOString(), durationMin: minutes,
    ...(title ? { dayName: title } : {}), source: 'app', entries
  };
}

/**
 * Guarda o treino digitado: entra no histórico com a data dele, faz o check-in daquele dia e não
 * gera recorde (como o treino passado do M15). Data futura não entra.
 */
export function addTypedWorkout(data: AppData, workout: Workout, now: Date): ActionResult {
  if (workout.date > toDateKey(now) || data.workouts.some(w => w.id === workout.id)) return { data, events: [] };
  const draft = structuredClone(data);
  const w = structuredClone(workout);
  if (isDeloadDate(draft, w.date)) w.deload = true;
  draft.workouts = [...draft.workouts, w].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.startedAt ?? '').localeCompare(b.startedAt ?? '')));
  touch(draft, key.workout(w.id), now);
  const events: RewardEvent[] = [];
  draft.checkins[w.date] ??= { dayKey: null };
  touch(draft, key.checkin(w.date), now);
  grantCheckin(draft, w.date, true, now, events);
  return { data: draft, events };
}
