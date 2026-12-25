// KT11: os dados do app como registros, para a ponte com o Room. Cada plano, treino, pesagem ou carimbo é
// um registro com categoria e id; o resto fica em documentos. Assim um toque manda só o que mudou, e não o
// histórico inteiro. Separar e juntar não perde nada: o que esta versão não conhece fica no documento 'root'.
import type { AppData } from '../domain/model';

type Obj = Record<string, unknown>;
export type Entry = readonly [id: string, value: unknown];
export interface DataRecord { c: string; id: string; v: unknown }

/** Um registro que mudou. `after`: vai logo depois deste id (null = primeiro). Sem `after`, fica onde está ou entra no fim. */
export type RecordChange =
  | { c: string; id: string; del: true }
  | { c: string; id: string; v?: unknown; after?: string | null };

/** Documentos: um registro só (id vazio), sem as coleções que saem dele. */
const DOCUMENTS = ['root', 'profile', 'gamification', 'settings', 'rpg', 'sync', 'meta'] as const;

/** Coleções: mapas por chave, ou listas com o id de cada item. O nome da categoria é o caminho nos dados. */
const LISTS: Record<string, (item: Obj) => string> = { workouts: w => String(w.id), 'profile.weighIns': w => String(w.date) };
const MAPS = [
  'plans', 'checkins', 'water', 'measurements', 'dayNotes', 'activities', 'protocols', 'doses', 'healthLog', 'moves', 'extraDays',
  'gamification.checkinXP', 'gamification.waterBonus', 'gamification.streakBonuses', 'gamification.challengeBonus', 'gamification.freeMealRewards',
  'gamification.achievements', 'gamification.birthdayGreeted', 'gamification.nightCheckins', 'gamification.activatedPlans',
  'sync.changed', 'sync.deleted'
];
/** Todas as categorias, na ordem em que o Kotlin as devolve (DataContract.CATEGORIES). */
export const CATEGORIES: readonly string[] = [...DOCUMENTS, ...MAPS, ...Object.keys(LISTS)];

const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Ids repetidos (duas pesagens na mesma data) ganham "#2", "#3": o mesmo dado gera sempre o mesmo id. */
function listEntries(items: readonly unknown[], idOf: (item: Obj) => string): Entry[] {
  const seen = new Map<string, number>();
  return items.map(item => {
    const id = idOf(item as Obj), n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return [n === 1 ? id : `${id}#${n}`, item] as const;
  });
}

/** Os dados separados por categoria, sem copiar os registros. */
export function splitData(data: AppData): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>();
  const root: Obj = { ...data };
  const docs: Record<string, Obj> = { root };
  for (const name of DOCUMENTS) {
    if (name === 'root' || !isObj(root[name])) continue;
    docs[name] = { ...root[name] };
    delete root[name];
  }
  for (const c of [...MAPS, ...Object.keys(LISTS)]) {
    const [doc, field] = c.includes('.') ? c.split('.') as [string, string] : ['root', c];
    const holder = docs[doc], value = holder?.[field];
    if (!holder || value === undefined) continue;
    const idOf = LISTS[c];
    const entries = idOf ? (Array.isArray(value) ? listEntries(value, idOf) : null) : isObj(value) ? Object.entries(value).filter(([, v]) => v !== undefined) : null;
    // vazia fica no documento: vazia e ausente são coisas diferentes
    if (!entries?.length) continue;
    out.set(c, entries);
    delete holder[field];
  }
  for (const [name, doc] of Object.entries(docs)) out.set(name, [['', doc]]);
  return out;
}

/** O contrário de splitData. Null sem nenhum registro (banco vazio). */
export function joinRecords(records: readonly DataRecord[]): AppData | null {
  if (!records.length) return null;
  const docs: Record<string, Obj> = {};
  for (const r of records) if ((DOCUMENTS as readonly string[]).includes(r.c)) docs[r.c] = { ...(r.v as Obj) };
  const root = docs.root;
  if (!root) throw new Error('Os dados do Android vieram sem a parte principal.');
  for (const r of records) {
    if ((DOCUMENTS as readonly string[]).includes(r.c)) continue;
    if (!CATEGORIES.includes(r.c)) throw new Error(`Categoria desconhecida: ${r.c}`);
    const [doc, field] = r.c.includes('.') ? r.c.split('.') as [string, string] : ['root', r.c];
    const holder = docs[doc];
    if (!holder) throw new Error(`Faltou a parte ${doc} dos dados.`);
    if (LISTS[r.c]) ((holder[field] ??= []) as unknown[]).push(r.v);
    else ((holder[field] ??= {}) as Obj)[r.id] = r.v;
  }
  for (const [name, doc] of Object.entries(docs)) if (name !== 'root') root[name] = doc;
  return root as unknown as AppData;
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** O que falta para `before` virar `after`: primeiro o que sai, depois o que entra, muda ou troca de lugar. */
export function diffEntries(c: string, before: readonly Entry[], after: readonly Entry[]): RecordChange[] {
  const old = new Map(before), kept = new Set(after.map(([id]) => id));
  const out: RecordChange[] = before.filter(([id]) => !kept.has(id)).map(([id]) => ({ c, id, del: true }));
  const stay = before.map(([id]) => id).filter(id => kept.has(id));
  const placed = new Set<string>();
  let next = 0, previous: string | null = null;
  for (const [id, v] of after) {
    while (next < stay.length && placed.has(stay[next]!)) next++;
    const known = old.has(id), changed = !known || !same(old.get(id), v);
    const inPlace = known ? stay[next] === id : next >= stay.length;
    if (known && inPlace) next++;
    if (!inPlace) placed.add(id);
    if (changed || !inPlace) out.push({ c, id, ...(changed ? { v } : {}), ...(inPlace ? {} : { after: previous }) });
    previous = id;
  }
  return out;
}

export function diffData(before: AppData | null, after: AppData): RecordChange[] {
  if (before === after) return [];
  const old = before ? splitData(before) : new Map<string, Entry[]>(), now = splitData(after);
  return CATEGORIES.flatMap(c => diffEntries(c, old.get(c) ?? [], now.get(c) ?? []));
}

/**
 * As mudanças de `before` para `mine`, refeitas sobre `theirs`: o que cada lado mudou fica. No mesmo registro, junta
 * campo a campo; no mesmo campo, vale `mine`. Repetir dá o mesmo resultado.
 */
export function mergeData(before: AppData, mine: AppData, theirs: AppData): AppData {
  const changes = diffData(before, mine);
  if (!changes.length) return theirs;
  const old = splitData(before), now = splitData(theirs);
  for (const change of changes) {
    const list = [...(now.get(change.c) ?? [])], at = list.findIndex(([id]) => id === change.id);
    if ('del' in change) { if (at >= 0) list.splice(at, 1); }
    else {
      const was = old.get(change.c)?.find(([id]) => id === change.id)?.[1], there = at >= 0 ? list[at]![1] : undefined;
      const value = !('v' in change) ? there ?? was : isObj(change.v) && isObj(was) && isObj(there) ? mergeFields(was, change.v, there) : change.v;
      const entry: Entry = [change.id, value];
      if (at >= 0 && change.after === undefined) list[at] = entry;
      else {
        if (at >= 0) list.splice(at, 1);
        const near = change.after ? list.findIndex(([id]) => id === change.after) : -1;
        list.splice(change.after === null ? 0 : near >= 0 ? near + 1 : list.length, 0, entry);
      }
    }
    now.set(change.c, list);
  }
  return joinRecords([...now].flatMap(([c, list]) => list.map(([id, v]) => ({ c, id, v }))))!;
}

function mergeFields(before: Obj, mine: Obj, theirs: Obj): Obj {
  const out = { ...theirs };
  for (const k of new Set([...Object.keys(before), ...Object.keys(mine)])) {
    if (same(before[k], mine[k])) continue;
    if (mine[k] === undefined) delete out[k];
    else out[k] = mine[k];
  }
  return out;
}

/** Limites de um envio (DataContract, no Kotlin). */
export const MAX_CHANGES = 200;
export const MAX_PART_CHARS = 512 * 1024;

/** Divide as mudanças em partes que cabem num envio. Um registro maior que o limite vai sozinho. */
export function splitParts(changes: readonly RecordChange[], maxChanges = MAX_CHANGES, maxChars = MAX_PART_CHARS): RecordChange[][] {
  const parts: RecordChange[][] = [[]];
  let size = 0;
  for (const change of changes) {
    const chars = JSON.stringify(change).length + 1, current = parts.at(-1)!;
    if (current.length && (current.length >= maxChanges || size + chars > maxChars)) { parts.push([change]); size = chars; }
    else { current.push(change); size += chars; }
  }
  return parts;
}
