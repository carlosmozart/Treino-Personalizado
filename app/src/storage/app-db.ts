// Banco do app novo: o documento AppData e a cópia bruta dos dados antigos.
import { SCHEMA_VERSION, type AppData } from '../domain/model';
import type { BackupKey } from '../domain/backup-crypto';
import { normalizeAppData } from '../domain/sync';
import type { ActiveSession } from '../domain/session';
import { idbDelete, idbGet, idbPut, openDb } from './idb';

export const APP_DB = 'treino-app';
const STORE = 'data';
const DATA_KEY = 'app';
const LEGACY_SNAPSHOT_KEY = 'legacy-snapshot';
/** Treino em andamento: fica à parte porque é gravado a cada toque. */
const SESSION_KEY = 'session';

/** Os dados que o app não conseguiu abrir, guardados antes de restaurar um backup por cima. */
const UNREADABLE_KEY = 'unreadable';

/** A chave da senha do backup automático: só neste aparelho, nunca nos dados nem nos backups. */
const AUTO_BACKUP_KEY = 'auto-backup-key';

export interface LegacySnapshot {
  takenAt: string;
  raw: Record<string, string>;
}

export function openAppDb(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return openDb(APP_DB, 1, db => db.createObjectStore(STORE), factory);
}

export async function loadAppData(db: IDBDatabase): Promise<AppData | null> {
  const data = await idbGet<AppData>(db, STORE, DATA_KEY);
  if (!data) return null;
  if (data.schemaVersion !== SCHEMA_VERSION) throw new Error(`Versão de dados desconhecida: ${String(data.schemaVersion)}`);
  return normalizeAppData(data, new Date());
}

/** O que está gravado, sem conferir nada: para salvar uma cópia quando os dados não abrem. */
export async function loadRaw(db: IDBDatabase): Promise<{ data: unknown; session: unknown }> {
  return { data: await idbGet(db, STORE, DATA_KEY), session: await idbGet(db, STORE, SESSION_KEY) };
}

/** Troca dados que não abrem pelos de um backup; os antigos continuam no aparelho, à parte. */
export async function replaceUnreadable(db: IDBDatabase, data: AppData): Promise<void> {
  const old = await loadRaw(db);
  if (old.data !== undefined) await idbPut(db, STORE, UNREADABLE_KEY, old);
  await saveAppData(db, data);
}

export function saveAppData(db: IDBDatabase, data: AppData): Promise<void> {
  return idbPut(db, STORE, DATA_KEY, data);
}

export async function loadAutoBackupKey(db: IDBDatabase): Promise<BackupKey | null> {
  return (await idbGet<BackupKey>(db, STORE, AUTO_BACKUP_KEY)) ?? null;
}

export function saveAutoBackupKey(db: IDBDatabase, key: BackupKey | null): Promise<void> {
  return key ? idbPut(db, STORE, AUTO_BACKUP_KEY, key) : idbDelete(db, STORE, AUTO_BACKUP_KEY);
}

export function loadLegacySnapshot(db: IDBDatabase): Promise<LegacySnapshot | undefined> {
  return idbGet<LegacySnapshot>(db, STORE, LEGACY_SNAPSHOT_KEY);
}

export function saveLegacySnapshot(db: IDBDatabase, snapshot: LegacySnapshot): Promise<void> {
  return idbPut(db, STORE, LEGACY_SNAPSHOT_KEY, snapshot);
}

export function loadSession(db: IDBDatabase): Promise<ActiveSession | undefined> {
  return idbGet<ActiveSession>(db, STORE, SESSION_KEY);
}

export function saveSession(db: IDBDatabase, session: ActiveSession | null, expectedId?: string | null): Promise<void> {
  if (expectedId !== undefined) return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const draft = store.get(SESSION_KEY) as IDBRequest<ActiveSession | undefined>;
    let cause: unknown;
    draft.onsuccess = () => {
      if ((draft.result?.id ?? null) !== expectedId) {
        cause = new SessionConflictError();
        tx.abort();
        return;
      }
      try {
        if (session) store.put(session, SESSION_KEY);
        else store.delete(SESSION_KEY);
      } catch (error) { cause = error; tx.abort(); }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(cause ?? tx.error ?? new Error('A gravação foi interrompida.'));
  });
  return session ? idbPut(db, STORE, SESSION_KEY, session) : idbDelete(db, STORE, SESSION_KEY);
}

/** O rascunho gravado é de outro treino (o app aberto em duas janelas). */
export class SessionConflictError extends Error {
  constructor() {
    super('Há outro treino em andamento gravado neste aparelho.');
    this.name = 'SessionConflictError';
  }
}

/**
 * KT01: conclui o treino numa transação só: grava os dados (já com o treino no histórico) e apaga o
 * rascunho dele. Só resolve com tudo confirmado; qualquer falha desfaz as duas coisas.
 */
export function finishSession(db: IDBDatabase, data: AppData, sessionId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    let cause: unknown = null;
    const undo = (error: unknown) => { cause = error; tx.abort(); };
    const draft = store.get(SESSION_KEY) as IDBRequest<ActiveSession | undefined>;
    draft.onsuccess = () => {
      if (draft.result && draft.result.id !== sessionId) { undo(new SessionConflictError()); return; }
      try {
        store.put(data, DATA_KEY);
        store.delete(SESSION_KEY);
      } catch (error) { undo(error); }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(cause ?? tx.error ?? new Error('A gravação foi interrompida.'));
  });
}

/** Os dados de antes da última restauração, para voltar atrás. */
const PREVIOUS_KEY = 'before-restore';

export interface PreviousData { at: string; data: AppData }

export async function loadPrevious(db: IDBDatabase): Promise<PreviousData | null> {
  return (await idbGet<PreviousData>(db, STORE, PREVIOUS_KEY)) ?? null;
}

export function dropPrevious(db: IDBDatabase): Promise<void> {
  return idbDelete(db, STORE, PREVIOUS_KEY);
}

/** KT03: troca os dados pelos restaurados e guarda os de antes, juntos ou nada. O treino aberto fica. */
export function replaceAppData(db: IDBDatabase, data: AppData, previous: PreviousData): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    store.put(previous, PREVIOUS_KEY);
    store.put(data, DATA_KEY);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('A gravação foi interrompida.'));
  });
}
