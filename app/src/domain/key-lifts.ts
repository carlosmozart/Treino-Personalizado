// Y30: exercícios principais na Evolução: até 8, que viram atalhos e vêm primeiro na lista.
import type { ActionResult } from './actions';
import { updateSettings } from './actions';
import type { AppData } from './model';

export const MAX_KEY_LIFTS = 8;

/** Fixa ou solta um exercício (pelo nome normalizado). Com 8 fixados, um novo não entra. */
export function toggleKeyLift(data: AppData, key: string, now: Date): ActionResult {
  const list = data.settings.keyLifts ?? [];
  if (list.includes(key)) return updateSettings(data, { keyLifts: list.filter(k => k !== key) }, now);
  if (!key || list.length >= MAX_KEY_LIFTS) return { data, events: [] };
  return updateSettings(data, { keyLifts: [...list, key] }, now);
}

/** Os fixados que ainda estão no histórico (na ordem em que foram fixados) e o resto, como veio. */
export function splitKeyLifts<T extends { key: string }>(list: readonly T[], keyLifts: readonly string[] = []): { pinned: T[]; rest: T[] } {
  const pinned = keyLifts.flatMap(k => list.filter(e => e.key === k));
  return { pinned, rest: list.filter(e => !keyLifts.includes(e.key)) };
}
