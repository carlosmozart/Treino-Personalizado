// Acesso ao banco do app novo usado pela store, com a conexão reaproveitada (e refeita se cair).
import type { BackupKey } from '../domain/backup-crypto';
import type { AppData } from '../domain/model';
import type { ActiveSession } from '../domain/session';
import { loadAutoBackupKey, loadCloudState, loadSession, openAppDb, saveAppData, saveAutoBackupKey, saveCloudState, saveSession } from './app-db';
import { idbConnection } from './idb';
import type { CloudState } from '../sync/controller';

export interface Repository {
  saveData(data: AppData): Promise<void>;
  loadSession(): Promise<ActiveSession | null>;
  saveSession(session: ActiveSession | null): Promise<void>;
  loadCloudState(): Promise<CloudState>;
  saveCloudState(state: CloudState): Promise<void>;
  /** A chave do backup automático com senha; null sem senha. */
  loadAutoBackupKey(): Promise<BackupKey | null>;
  saveAutoBackupKey(key: BackupKey | null): Promise<void>;
}

/** O banco só é aberto no primeiro uso (importar o módulo não toca no IndexedDB). */
export function idbRepository(factory?: IDBFactory): Repository {
  const run = idbConnection(() => openAppDb(factory ?? indexedDB));
  return {
    saveData: data => run(db => saveAppData(db, data)),
    loadSession: async () => (await run(loadSession)) ?? null,
    saveSession: session => run(db => saveSession(db, session)),
    loadCloudState: () => run(loadCloudState),
    saveCloudState: state => run(db => saveCloudState(db, state)),
    loadAutoBackupKey: () => run(loadAutoBackupKey),
    saveAutoBackupKey: key => run(db => saveAutoBackupKey(db, key))
  };
}
