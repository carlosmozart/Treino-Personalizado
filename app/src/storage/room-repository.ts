// KT11: o mesmo Repository da store, gravando no Room pela ponte. Entra em uso quando a base vira o Room
// (active-base.ts). Guarda a última versão confirmada e manda só a diferença, um pedido por vez.
import type { AppData } from '../domain/model';
import type { ActiveSession } from '../domain/session';
import { normalizeAppData } from '../domain/sync';
import { SCHEMA_VERSION } from '../domain/model';
import { sendOperation, type OperationRequest, type OperationTransport } from '../platform/native-operation';
import { SessionConflictError, type PreviousData } from './app-db';
import { diffData, joinRecords, splitParts, type DataRecord, type RecordChange } from './records';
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

/** O estado da tela ficou desatualizado. É preciso reler antes de gravar. */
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
  const apply = async (data: AppData) => {
    const changes = diffData(base, data);
    if (changes.length) await send('data.apply', {}, changes, () => { base = data; });
  };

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
      base = data; revision = first; loaded = true; unsure = null; needsReload = null;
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
      await send('data.replace', { at }, diffData(null, data), () => { base = data; loaded = true; });
    }),
    loadSession: () => inOrder(async () => ((await native.draft()).session as ActiveSession | null) ?? null),
    saveSession: session => inOrder(async () => { await ready(); await send('draft.save', { session }, [], () => undefined); }),
    finishSession: (data, sessionId) => inOrder(async () => {
      await ready();
      await send('workout.finish', { sessionId }, diffData(base, data), () => { base = data; });
    }),
    replaceData: (data, previous) => inOrder(async () => {
      await ready();
      // o Android guarda como "de antes" o que ele tem: primeiro grava o que ainda estava só na memória
      await apply(previous.data);
      await send('data.replace', { at: previous.at }, diffData(null, data), () => { base = data; });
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
    dropPrevious: () => inOrder(async () => { await ready(); await send('previous.drop', {}, [], () => undefined); }),
    loadAutoBackupKey: keys.loadAutoBackupKey,
    saveAutoBackupKey: keys.saveAutoBackupKey
  };
}
