// A prévia de restaurar um backup (KT03): o que entra ao juntar e o que some ao substituir, contado
// com a mesma junção que vai valer.
import type { AppData } from './model';
import { key, mergeAppData } from './sync';

export interface RecordCount { workouts: number; plans: number; others: number }
export interface RestorePreview {
  file: { workouts: number; plans: number; from: string | null; to: string | null };
  /** Juntar: registros que só existem no arquivo e entram. */
  adds: RecordCount;
  /** Juntar: registros daqui que mudam para a versão do arquivo (mais nova). */
  updates: number;
  /** Substituir: registros que só existem neste aparelho e somem. */
  loses: RecordCount;
}

/** Cada registro da pessoa, pela chave de sincronização. */
function records(d: AppData): Map<string, string> {
  const out = new Map<string, string>();
  const add = (prefix: (id: string) => string, all: Record<string, unknown> = {}) => { for (const [id, v] of Object.entries(all)) out.set(prefix(id), JSON.stringify(v)); };
  for (const w of d.workouts) out.set(key.workout(w.id), JSON.stringify(w));
  for (const w of d.profile.weighIns) out.set(key.weighIn(w.date), String(w.weight));
  add(key.plan, d.plans); add(key.checkin, d.checkins); add(key.water, d.water); add(key.measure, d.measurements);
  add(key.dayNote, d.dayNotes); add(key.move, d.moves); add(key.extra, d.extraDays); add(key.activity, d.activities);
  add(key.protocol, d.protocols); add(key.dose, d.doses); add(key.health, d.healthLog);
  return out;
}

function count(from: Map<string, string>, without: Map<string, string>): RecordCount {
  const n = { workouts: 0, plans: 0, others: 0 };
  for (const k of from.keys()) if (!without.has(k)) n[k.startsWith('workout:') ? 'workouts' : k.startsWith('plan:') ? 'plans' : 'others']++;
  return n;
}

export function restorePreview(current: AppData, file: AppData): RestorePreview {
  const here = records(current), there = records(file), merged = records(mergeAppData(current, file));
  const dates = file.workouts.map(w => w.date).sort();
  return {
    file: { workouts: file.workouts.length, plans: Object.keys(file.plans).length, from: dates[0] ?? null, to: dates.at(-1) ?? null },
    adds: count(merged, here),
    updates: [...merged].filter(([k, v]) => here.has(k) && here.get(k) !== v).length,
    loses: count(here, there)
  };
}
