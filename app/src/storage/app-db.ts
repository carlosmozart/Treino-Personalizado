// Banco do app novo: o documento AppData e a cópia bruta dos dados antigos.
import { SCHEMA_VERSION, type AppData } from '../domain/model';
import type { BackupKey } from '../domain/backup-crypto';
import { normalizeAppData } from '../domain/sync';
import type { ActiveSession } from '../domain/session';
import { INITIAL_CLOUD_STATE, type CloudState } from '../sync/controller';
import { idbDelete, idbGet, idbPut, openDb } from './idb';

export const APP_DB = 'treino-app';
const STORE = 'data';
const DATA_KEY = 'app';
const LEGACY_SNAPSHOT_KEY = 'legacy-snapshot';
/** Treino em andamento: fica à parte porque é gravado a cada toque. */
const SESSION_KEY = 'session';
/** O que o aparelho lembra da nuvem (revisão, última sincronização, pendências). */
const CLOUD_STATE_KEY = 'cloud-state';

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

export function saveSession(db: IDBDatabase, session: ActiveSession | null): Promise<void> {
  return session ? idbPut(db, STORE, SESSION_KEY, session) : idbDelete(db, STORE, SESSION_KEY);
}

export async function loadCloudState(db: IDBDatabase): Promise<CloudState> {
  return (await idbGet<CloudState>(db, STORE, CLOUD_STATE_KEY)) ?? { ...INITIAL_CLOUD_STATE };
}

export function saveCloudState(db: IDBDatabase, state: CloudState): Promise<void> {
  return idbPut(db, STORE, CLOUD_STATE_KEY, state);
}
