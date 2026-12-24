// O lado do Android do contrato, em memória, para os testes (não é importado pelo app). As mesmas regras do
// RoomDataRepository; a gravação que sai daqui (room-sequence.json) é repetida no Room de verdade.
import type { OperationRequest, OperationResult } from '../platform/native-operation';
import type { AppData, Workout } from '../domain/model';
import { tableTotals } from './rehearsal-check';
import { CATEGORIES, type DataRecord, type Entry, type RecordChange } from './records';
import type { HistoryCursor, NativeData } from './room-repository';

interface World { revision: number; tables: Map<string, Entry[]>; draft: { id: string } | null; previous: { at: string; records: DataRecord[] } | null }
export interface Step { method: string; input: unknown; output: unknown }

const copy = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T);

export function memoryNative(steps: Step[] = []) {
  let world: World = { revision: 0, tables: new Map(), draft: null, previous: null };
  const done = new Map<string, OperationResult>();
  let staged: { batchId: string; parts: Map<number, RecordChange[]> } | null = null;
  /** Falhas a provocar: 'lost' grava e perde a resposta; 'dropped' perde antes de chegar. */
  const faults: ('lost' | 'dropped' | OperationResult)[] = [];

  const records = () => CATEGORIES.flatMap(c => (world.tables.get(c) ?? []).map(([id, v]) => ({ c, id, v })));

  function apply(w: World, change: RecordChange) {
    const list = [...(w.tables.get(change.c) ?? [])], at = list.findIndex(([id]) => id === change.id);
    if ('del' in change) list.splice(at, 1);
    else {
      const entry: Entry = [change.id, 'v' in change ? change.v : list[at]![1]];
      if (change.after === undefined) { if (at >= 0) list[at] = entry; else list.push(entry); }
      else {
        if (at >= 0) list.splice(at, 1);
        list.splice(change.after === null ? 0 : list.findIndex(([id]) => id === change.after) + 1, 0, entry);
      }
    }
    w.tables.set(change.c, list);
  }

  function execute(r: OperationRequest): OperationResult {
    const before = done.get(r.attemptId);
    if (before) return before;
    const fail = (code: 'CONFLICT' | 'DRAFT_CONFLICT' | 'BAD_INPUT'): OperationResult => ({ ok: false, attemptId: r.attemptId, code, revision: world.revision });
    if (r.expectedRevision !== world.revision) return fail('CONFLICT');
    const input = r.input as { changes?: RecordChange[]; batchId?: string; parts?: number; session?: { id: string } | null; sessionId?: string; at?: string };
    const changes = input.batchId ? Array.from({ length: input.parts! }, (_, i) => staged?.batchId === input.batchId ? staged?.parts.get(i) : undefined) : [input.changes ?? []];
    if (changes.some(c => !c)) return fail('BAD_INPUT');
    const next: World = { ...world, tables: new Map(world.tables), revision: world.revision + 1 };
    if (r.name === 'draft.save') next.draft = input.session ?? null;
    if (r.name === 'workout.finish') {
      if (world.draft && world.draft.id !== input.sessionId) return fail('DRAFT_CONFLICT');
      next.draft = null;
    }
    if (r.name === 'data.replace') { const old = records(); next.previous = old.length ? { at: input.at!, records: old } : null; next.tables = new Map(); }
    if (r.name === 'previous.drop') next.previous = null;
    for (const change of changes.flat()) apply(next, change!);
    world = next;
    staged = null;
    const result: OperationResult = { ok: true, attemptId: r.attemptId, revision: world.revision };
    done.set(r.attemptId, result);
    return result;
  }

  const past = (w: Workout, c: HistoryCursor | null) => !c || (w.date !== c.date ? w.date < c.date : (w.startedAt ?? '') !== c.startedAt ? (w.startedAt ?? '') < c.startedAt : w.id < c.id);
  function history(before: HistoryCursor | null, limit: number, keep: (w: Workout) => boolean) {
    const order = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);
    const items = (world.tables.get('workouts') ?? []).map(([, v]) => v as Workout).filter(w => keep(w) && past(w, before))
      .sort((a, b) => order(a.date, b.date) || order(a.startedAt ?? '', b.startedAt ?? '') || order(a.id, b.id)).slice(0, limit);
    const last = items.length === limit ? items.at(-1) : undefined;
    return { items, next: last ? { date: last.date, startedAt: last.startedAt ?? '', id: last.id } : null };
  }

  /** Passa pela "ponte": tudo vira JSON na ida e na volta, e fica anotado. */
  const call = <I, O>(method: string, work: (input: I) => O) => async (input: I): Promise<O> => {
    const sent = copy(input), output = copy(work(sent));
    steps.push({ method, input: copy(sent) ?? {}, output: copy(output) ?? {} });
    return output;
  };
  const send = call('send', execute);
  const native: NativeData = {
    send: async request => {
      const fault = faults.shift();
      if (fault === 'dropped') throw new Error('ponte caiu');
      if (typeof fault === 'object') return { ...fault, attemptId: request.attemptId };
      const result = await send(request);
      if (fault === 'lost') throw new Error('resposta perdida');
      return result;
    },
    find: attemptId => call('find', ({ attemptId: id }: { attemptId: string }) => done.get(id) ?? null)({ attemptId }),
    stage: call('stage', ({ batchId, part, changes }) => {
      if (staged?.batchId !== batchId) staged = { batchId, parts: new Map() };
      staged.parts.set(part, changes);
    }),
    page: call('page', ({ cursor, limit }) => {
      const all = records(), from = cursor ? all.findIndex(r => `${r.c}:${r.id}` === cursor) + 1 : 0, list = all.slice(from, from + limit), last = list.at(-1);
      return { revision: world.revision, records: list, next: last && list.length === limit ? `${last.c}:${last.id}` : null };
    }),
    draft: () => call('draft', () => ({ revision: world.revision, session: world.draft }))({}),
    previous: call('previous', () => world.previous && { ...world.previous, next: null }),
    workouts: call('workouts', ({ before, limit }) => {
      const { items, next } = history(before, limit, () => true);
      return { items: items.map(w => ({
        id: w.id, date: w.date, ...(w.startedAt ? { startedAt: w.startedAt } : {}), ...(w.dayName !== undefined ? { dayName: w.dayName } : {}),
        ...(w.durationMin !== undefined ? { durationMin: w.durationMin } : {}), exercises: w.entries.length, sets: w.entries.reduce((n, e) => n + e.sets.length, 0)
      })), next };
    }),
    exercise: call('exercise', ({ key, before, limit }) => {
      const { items, next } = history(before, limit, w => w.entries.some(e => e.key === key));
      return { items: items.flatMap(w => w.entries.filter(e => e.key === key).map(e => ({
        workoutId: w.id, date: w.date, ...(w.startedAt ? { startedAt: w.startedAt } : {}), name: e.name, mode: e.mode, sets: e.sets
      }))), next };
    })
  };
  return { native, faults, world: () => world, stagedParts: (batchId: string) => (staged?.batchId === batchId ? [...staged.parts.keys()].sort((a, b) => a - b) : []) };
}

interface CopyInput { source: string; generation: string; batchId: string; attemptId: string; id: string; kind: string; offset: number; data: string; meta: object; full?: object; thumb?: object }

/** O DataCopy do Android (KT12), em memória. Anota cada chamada, para o Kotlin repetir. */
export function memoryCopy(steps: Step[] = []) {
  type Run = { generation: string; source: string; at?: string; db: ReturnType<typeof memoryNative>; blocks: Map<string, number[]>; photos: Map<string, Record<string, unknown>> };
  let run: Run | null = null, count = 0;
  /** Antes de cada chamada; lançar aqui é a ponte falhando. `lost`: o Android fez, a resposta sumiu. */
  const hooks: { before?: (method: string, input: Record<string, unknown>) => void; lost?: (method: string) => boolean } = {};
  /** AppBase: a cópia que virou base, ou a base perdida à espera de um backup. `broken`: o banco não abre. */
  const base = { active: false, lost: false, broken: false };
  const bad = () => Object.assign(new Error('BadInput'), { code: 'BAD_INPUT' });

  async function answer(method: string, input: CopyInput): Promise<unknown> {
    if (method === 'promote' || method === 'setAside' || base.active || base.lost) { const out = await asBase(method, input); if (out !== undefined) return out; }
    if (method === 'end') { run = null; return {}; }
    if (method === 'begin') {
      const resumed = run?.source === input.source;
      if (!resumed) run = { generation: `geracao-${String(++count).padStart(4, '0')}`, source: input.source, db: memoryNative(), blocks: new Map(), photos: new Map() };
      return { generation: run!.generation, schema: 1, resumed };
    }
    if (!run || input.generation !== run.generation) throw bad();
    const { native, world, stagedParts } = run.db, workouts = () => (world().tables.get('workouts') ?? []).map(([, v]) => v as Workout);
    switch (method) {
      case 'staged': return stagedParts(input.batchId);
      case 'photoBlock': {
        const key = `${input.id}/${input.kind}`, have = run.blocks.get(key) ?? [];
        if (input.offset > have.length) throw bad();
        run.blocks.set(key, [...have.slice(0, input.offset), ...Uint8Array.from(atob(input.data), c => c.charCodeAt(0))]);
        return {};
      }
      case 'photo': run.photos.set(input.id, { id: input.id, meta: input.meta, full: input.full ?? null, thumb: input.thumb ?? null }); return {};
      case 'photos': return [...run.photos.values()].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
      case 'check': return { integrity: 'ok', references: true, ...tableTotals({ workouts: workouts() } as AppData), peakBytes: 1 };
      case 'find': return native.find(input.attemptId);
      default: return (native as unknown as Record<string, (i: unknown) => Promise<unknown>>)[method]!(input);
    }
  }
  async function asBase(method: string, input: CopyInput): Promise<unknown> {
    if (base.broken && method !== 'setAside') throw Object.assign(new Error('SQLiteDatabaseCorruptException'), { code: 'UNAVAILABLE' });
    if (method === 'setAside') {
      if (base.active && !base.broken) throw bad();
      if (base.active) run = null;
      Object.assign(base, { active: false, lost: true, broken: false });
      return {};
    }
    if (method === 'promote') {
      if (!run || input.generation !== run.generation) throw bad();
      Object.assign(base, { active: true, lost: false });
      return {};
    }
    if (!base.active) return undefined;
    if (method === 'begin' || method === 'end') throw bad();
    input.generation = run!.generation;
    const image = (kind: string) => run!.blocks.get(`${input.id}/${kind}`) ?? [];
    switch (method) {
      case 'photoList': return [...run!.photos.values()];
      case 'photoRead': return { data: btoa(String.fromCharCode(...image(input.kind).slice(input.offset, input.offset + 300))) };
      case 'photoMeta': run!.photos.set(input.id, { ...run!.photos.get(input.id), meta: input.meta }); return {};
      case 'photoDelete': run!.photos.delete(input.id); return {};
      default: return undefined;
    }
  }
  return {
    hooks, current: () => run, base,
    describe: async () => ({
      minContract: 1, contract: 1, features: [], revision: run?.db.world().revision ?? 0,
      base: base.active || base.lost ? 'room' : 'indexeddb', migration: base.lost || base.broken ? 'failed' : base.active ? 'done' : run ? 'running' : 'none'
    }),
    bridge: {
      async call(method: string, input: object): Promise<unknown> {
        const sent = copy(input) as CopyInput & Record<string, unknown>;
        hooks.before?.(method, sent);
        const result = copy(await answer(method, sent)), output = result === undefined ? {} : result;
        steps.push({ method, input: copy(sent), output });
        if (hooks.lost?.(method)) throw new Error('resposta perdida');
        return copy(output);
      }
    }
  };
}
