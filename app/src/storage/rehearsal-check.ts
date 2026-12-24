// KT12: o que a cópia tem de diferente da origem. Só diz onde: categoria e campo, nunca o valor nem uma chave
// escrita pela pessoa (nome de exercício, data, medida).
import type { AppData } from '../domain/model';
import { DAY_KEYS, type DayKey } from '../domain/ai-plan';
import { toDateKey } from '../domain/dates';
import { exerciseOutlook, nextTime } from '../domain/exercise-outlook';
import { levelInfo } from '../domain/gamification';
import { rotationState } from '../domain/rotation';
import { startSession } from '../domain/session-start';
import { muscleBalance, statsSummary, weeklyVolume } from '../domain/stats';
import { recordIndex } from '../domain/strength';
import { normalizeAppData } from '../domain/sync';
import { exercisesInHistory, workoutVolume } from '../domain/workouts';
import { CATEGORIES, splitData } from './records';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Os caminhos em que dois valores diferem. Campo `undefined` e ausente são o mesmo; vazio, null e zero não. */
export function differentPaths(a: unknown, b: unknown, path: readonly string[] = []): string[][] {
  if (Object.is(a, b) || (a === 0 && b === 0)) return [];
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return [[...path, 'quantidade']];
    return a.flatMap((v, i) => differentPaths(v, b[i], [...path, '[]']));
  }
  if (isObj(a) && isObj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => differentPaths(a[k], b[k], [...path, k]));
  return [[...path]];
}

/** Só nestas partes o nome do campo é sempre do app; nas outras pode ser algo que a pessoa escreveu. */
const NAMED: Record<string, number> = { root: 1, profile: 1, gamification: 1, settings: 1, rpg: 1, sync: 1, meta: 1, plans: 6, workouts: 6, 'profile.weighIns': 1, activities: 1, doses: 1, healthLog: 1, protocols: 1 };
const label = (c: string, path: readonly string[]) => [c, ...path.slice(0, NAMED[c] ?? 0)].join(' › ');

function tally(paths: readonly string[]): string[] {
  const count = new Map<string, number>();
  for (const p of paths) count.set(p, (count.get(p) ?? 0) + 1);
  return [...count].map(([p, n]) => (n > 1 ? `${p} (${n} vezes)` : p));
}

/** Registro por registro, campo por campo, na ordem. */
export function dataDifferences(source: AppData, copy: AppData): string[] {
  const from = splitData(source), to = splitData(copy);
  return tally(CATEGORIES.flatMap(c => {
    const a = from.get(c) ?? [], b = new Map(to.get(c) ?? []);
    const ids = a.map(([id]) => id), kept = [...b.keys()], known = new Set(ids);
    const lost = ids.filter(id => !b.has(id)).length, extra = kept.filter(id => !known.has(id)).length;
    return [
      ...(lost ? [`${c}: faltam ${lost}`] : []),
      ...(extra ? [`${c}: sobram ${extra}`] : []),
      ...(!lost && !extra && ids.some((id, i) => id !== kept[i]) ? [`${c}: fora de ordem`] : []),
      ...a.flatMap(([id, v]) => (b.has(id) ? differentPaths(v, b.get(id)).map(p => label(c, p)) : []))
    ];
  }));
}

/** O que o app mostra a partir dos dados: as mesmas contas, sobre a origem e sobre a cópia. */
export function derivedFacts(raw: AppData, now: Date): Record<string, unknown> {
  const data = normalizeAppData(raw, now), isRecord = recordIndex(data.workouts), today = toDateKey(now);
  const keys = [...new Set(data.workouts.flatMap(w => w.entries.map(e => e.key)))];
  const days = (work: (planId: string, day: DayKey) => unknown) => Object.keys(data.plans).map(id => DAY_KEYS.map(day => work(id, day)));
  return {
    'resumo e sequência': statsSummary(data, now),
    volume: [weeklyVolume(data, now), data.workouts.map(w => workoutVolume(w))],
    'séries por músculo': muscleBalance(data, now, 3650),
    recordes: [data.workouts.map(w => w.entries.map(e => isRecord(w, e))), keys.map(k => exerciseOutlook(data.workouts, k))],
    XP: [data.gamification.totalXP, levelInfo(data.gamification.totalXP)],
    'próximo treino da rotação': Object.values(data.plans).map(p => rotationState(p, data.workouts, today)),
    'próxima sugestão': [days((id, day) => startSession(data, id, day, now, 'ensaio')), keys.map(k => nextTime(data, k, now))],
    exercícios: exercisesInHistory(data.workouts)
  };
}

export function derivedDifferences(source: AppData, copy: AppData, now: Date): string[] {
  const a = derivedFacts(source, now), b = derivedFacts(copy, now);
  return Object.keys(a).filter(k => differentPaths(a[k], b[k]).length > 0).map(k => `conta: ${k}`);
}

/** As somas que o Android faz direto nas tabelas (DataCopy.check). */
export interface TableTotals { workouts: number; exercises: number; sets: number; volumeG: number }

export function tableTotals(data: AppData): TableTotals {
  const entries = data.workouts.flatMap(w => w.entries);
  return {
    workouts: data.workouts.length, exercises: entries.length, sets: entries.reduce((n, e) => n + e.sets.length, 0),
    volumeG: entries.filter(e => e.mode === 'reps').flatMap(e => e.sets)
      .reduce((n, s) => n + (Number.isInteger(s.reps) && typeof s.weight === 'number' ? s.reps * Math.round(s.weight * 1000) : 0), 0)
  };
}
