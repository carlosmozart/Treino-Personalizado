// KT11: o mesmo Repository da store, gravando no Room pela ponte. Entra em uso quando a base vira o Room
// (active-base.ts). Guarda a última versão confirmada e manda só a diferença, um pedido por vez. KT16: uma tela em
// Kotlin também grava; quando a revisão mudou por fora, relê e junta em vez de gravar por cima.
import type { AppData } from '../domain/model';
import type { ActiveSession } from '../domain/session';
import { normalizeAppData } from '../domain/sync';
import { SCHEMA_VERSION } from '../domain/model';
import { sendOperation, type OperationRequest, type OperationTransport } from '../platform/native-operation';
import { SessionConflictError, type PreviousData } from './app-db';
import { diffData, joinRecords, mergeData, splitParts, type DataRecord, type RecordChange } from './records';
import type { Repository } from './repository';

/** Uma página de registros. `revision` diferente entre as páginas: os dados mudaram no meio da leitura. */
export interface RecordPage { revision: number; records: DataRecord[]; next: string | null }

/** Onde a página do histórico parou: data local, início ('' sem hora) e id, do mais novo para o mais antigo. */
export interface HistoryCursor { date: string; startedAt: string; id: string }
export interface WorkoutSummary { id: string; date: string; startedAt?: string; dayName?: string; durationMin?: number; exercises: number; sets: number }
export interface ExerciseSession { workoutId: string; date: string; startedAt?: string; name: string; mode: string; sets: unknown[] }

export interface NativeData extends OperationTransport {
  /** Guarda uma parte de um pedido grande, sem mudar os dados. Repetir a parte não a duplica. */
  stage(o: { batchId: string; part: number; changes: RecordChange[] }): Promise<void>;
  page(o: { cursor: string | null; limit: number }): Promise<RecordPage>;
  draft(): Promise<{ revision: number; session: unknown }>;
  /** Os dados de antes da última restauração, em páginas; null se não há. */
  previous(o: { cursor: string | null }): Promise<{ at: string; records: DataRecord[]; next: string | null } | null>;
  workouts(o: { before: HistoryCursor | null; limit: number }): Promise<{ items: WorkoutSummary[]; next: HistoryCursor | null }>;
  exercise(o: { key: string; before: HistoryCursor | null; limit: number }): Promise<{ items: ExerciseSession[]; next: HistoryCursor | null }>;
}

/** A ponte perdeu tanto a resposta quanto a consulta pelo id da tentativa. */
export class UnconfirmedOperationError extends Error {}

/** Outra tela mudou os dados; é preciso reler. Nunca grava por cima. */
export class RevisionConflictError extends Error {
  constructor(message = 'Os dados mudaram em outra tela. Reabra o app para continuar.') {
    super(message);
    this.name = 'RevisionConflictError';
  }
}

const MESSAGES: Record<string, string> = {
  NO_SPACE: 'O aparelho está sem espaço para gravar.',
  UNAVAILABLE: 'O banco de dados do Android não abriu.',
  UNSUPPORTED_VERSION: 'Esta tela não fala a mesma língua do banco de dados do Android.',
  unknown: 'O Android não confirmou a gravação.'
};

const PAGE = 100;
/** Quantas vezes reler e tentar de novo quando a revisão mudou por fora. */
const REREADS = 3;

type KeyStore = Pick<Repository, 'loadAutoBackupKey' | 'saveAutoBackupKey'>;

export interface RoomRepository extends Repository {
  /** Lê os dados e passa a gravar a partir deles; null com o banco vazio. */
  load(): Promise<AppData | null>;
  /** Troca tudo sem precisar entender o que está lá, que fica guardado como "de antes". Para dados que não abrem. */
  overwrite(data: AppData, at: string): Promise<void>;
}

/** `keys`: a chave do backup automático não sai do navegador (CryptoKey não vira JSON). */
export function roomRepository(native: NativeData, keys: KeyStore, makeId: () => string = () => crypto.randomUUID(), pageSize = PAGE): RoomRepository {
  /** O que o banco tem, pela última resposta. */
  let base: AppData | null = null, revision = 0, loaded = false;
  /** De onde partem os dados que a store manda. Diferente de `base` só enquanto ela não viu o que mudou por fora. */
  let view: AppData | null = null;
  let needsReload: RevisionConflictError | null = null;
  /** Pedido sem resposta: antes do próximo, pergunta se ele chegou a ser gravado. */
  let unsure: { attemptId: string; confirm: (revision: number) => void } | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const inOrder = <T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work, work);
    queue = run.catch(() => undefined);
    return run;
  };

  async function settle() {
    if (needsReload) throw needsReload;
    if (!unsure) return;
    const done = await native.find(unsure.attemptId);
    const pending = unsure;
    unsure = null;
    if (done?.ok) pending.confirm(done.revision);
  }

  async function send(name: string, input: object, changes: RecordChange[], onDone: () => void): Promise<void> {
    const attemptId = makeId(), parts = splitParts(changes);
    const big = parts.length > 1;
    if (big) for (const [part, list] of parts.entries()) await native.stage({ batchId: attemptId, part, changes: list });
    const request: OperationRequest = {
      name, version: 1, attemptId, expectedRevision: revision,
      input: { ...input, ...(big ? { batchId: attemptId, parts: parts.length } : { changes: parts[0]! }) }
    };
    const confirm = (at: number) => { revision = at; onDone(); };
    const result = await sendOperation(native, request);
    if (result.ok) { confirm(result.revision); return; }
    if (result.code === 'unknown') {
      unsure = { attemptId, confirm: at => {
        confirm(at);
        // A store recebeu falha e ainda contém o estado anterior. Um diff agora desfaria a transação.
        if (name === 'workout.finish' || name === 'data.replace') {
          needsReload = new RevisionConflictError('O Android confirmou a gravação anterior. Reabra o app e confira os dados antes de repetir as mudanças pendentes.');
          throw needsReload;
        }
      } };
      throw new UnconfirmedOperationError(MESSAGES.unknown);
    }
    if (result.code === 'DRAFT_CONFLICT') throw new SessionConflictError();
    if (result.code === 'CONFLICT') throw new RevisionConflictError();
    throw new Error(MESSAGES[result.code] ?? `O Android recusou a gravação (${result.code}).`);
  }

  const ready = async () => { if (!loaded) await read(); await settle(); };
  /** Tenta de novo sobre os dados relidos quando outra tela gravou no meio. */
  const retrying = async (work: () => Promise<void>) => {
    for (let left = REREADS; ; left--) {
      try { return await work(); }
      catch (e) {
        if (!(e instanceof RevisionConflictError) || !left) throw e;
        await reread();
      }
    }
  };
  /** Manda `data` junto com o que mudou por fora. `always`: o pedido vai mesmo sem mudança nos dados. */
  const put = (name: string, input: object, data: AppData, always: boolean) => retrying(async () => {
    const next = view && base && view !== base ? mergeData(view, data, base) : data;
    const changes = diffData(base, next), done = () => { base = next; view = data; };
    if (changes.length || always) await send(name, input, changes, done); else done();
  });
  const apply = (data: AppData) => put('data.apply', {}, data, false);

  async function reread() {
    const from = view;
    if (!await read()) throw new Error('Os dados sumiram do banco do Android.');
    view = from;
  }

  async function read(): Promise<AppData | null> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const records: DataRecord[] = [];
      let cursor: string | null = null, first: number | null = null, steady = true;
      do {
        const page: RecordPage = await native.page({ cursor, limit: pageSize });
        first ??= page.revision;
        steady = page.revision === first;
        records.push(...page.records);
        cursor = page.next;
      } while (cursor && steady);
      if (!steady) continue;
      const data = joinRecords(records);
      if (data && data.schemaVersion !== SCHEMA_VERSION) throw new Error(`Versão de dados desconhecida: ${String(data.schemaVersion)}`);
      base = view = data; revision = first; loaded = true; unsure = null; needsReload = null;
      return data;
    }
    throw new Error('Os dados não pararam de mudar durante a leitura.');
  }

  return {
    load: () => inOrder(async () => { const data = await read(); return data && normalizeAppData(data, new Date()); }),
    saveData: data => inOrder(async () => { await ready(); await apply(data); }),
    overwrite: (data, at) => inOrder(async () => {
      ({ revision } = await native.draft());
      unsure = null;
      await send('data.replace', { at }, diffData(null, data), () => { base = view = data; loaded = true; });
    }),
    loadSession: () => inOrder(async () => ((await native.draft()).session as ActiveSession | null) ?? null),
    saveSession: session => inOrder(async () => { await ready(); await retrying(() => send('draft.save', { session }, [], () => undefined)); }),
    finishSession: (data, sessionId) => inOrder(async () => {
      await ready();
      await put('workout.finish', { sessionId }, data, true);
    }),
    replaceData: (data, previous) => inOrder(async () => {
      await ready();
      // o Android guarda como "de antes" o que ele tem: primeiro grava o que ainda estava só na memória
      await apply(previous.data);
      await retrying(() => send('data.replace', { at: previous.at }, diffData(null, data), () => { base = view = data; }));
    }),
    refresh: () => inOrder(async () => {
      if (!loaded || !view) return null;
      await settle();
      if ((await native.draft()).revision !== revision) await reread();
      if (view === base) return null;
      const from = view;
      view = base;
      return { from, to: base! };
    }),
    loadPrevious: () => inOrder(async (): Promise<PreviousData | null> => {
      const records: DataRecord[] = [];
      let at = '', cursor: string | null = null;
      do {
        const page: Awaited<ReturnType<NativeData['previous']>> = await native.previous({ cursor });
        if (!page) return null;
        at = page.at;
        records.push(...page.records);
        cursor = page.next;
      } while (cursor);
      const data = joinRecords(records);
      return data && { at, data };
    }),
    dropPrevious: () => inOrder(async () => { await ready(); await retrying(() => send('previous.drop', {}, [], () => undefined)); }),
    loadAutoBackupKey: keys.loadAutoBackupKey,
    saveAutoBackupKey: keys.saveAutoBackupKey
  };
}
