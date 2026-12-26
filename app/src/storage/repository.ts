// Acesso ao banco do app novo usado pela store, com a conexão reaproveitada (e refeita se cair).
import type { BackupKey } from '../domain/backup-crypto';
import type { AppData } from '../domain/model';
import type { ActiveSession } from '../domain/session';
import { dropPrevious, finishSession, loadAutoBackupKey, loadPrevious, loadSession, openAppDb, replaceAppData, saveAppData, saveAutoBackupKey, saveSession, type PreviousData } from './app-db';
import { idbConnection } from './idb';

export interface Repository {
  saveData(data: AppData): Promise<void>;
  loadSession(): Promise<ActiveSession | null>;
  saveSession(session: ActiveSession | null, expectedId?: string | null): Promise<void>;
  /** Grava os dados com o treino concluído e apaga o rascunho dele, juntos ou nada. */
  finishSession(data: AppData, sessionId: string): Promise<void>;
  /** Troca os dados pelos restaurados, guardando os de antes. */
  replaceData(data: AppData, previous: PreviousData): Promise<void>;
  /**
   * O que outra tela (em Kotlin) gravou desde a última vez: de onde a página partia e o que o banco tem agora. Null sem
   * novidade. Chamar com a fila de gravação dos dados parada; quem chama passa a partir de `to`.
   */
  refresh?(): Promise<{ from: AppData; to: AppData } | null>;
  loadPrevious(): Promise<PreviousData | null>;
  dropPrevious(): Promise<void>;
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
    saveSession: (session, expectedId) => run(db => saveSession(db, session, expectedId)),
    finishSession: (data, sessionId) => run(db => finishSession(db, data, sessionId)),
    replaceData: (data, previous) => run(db => replaceAppData(db, data, previous)),
    loadPrevious: () => run(loadPrevious),
    dropPrevious: () => run(dropPrevious),
    loadAutoBackupKey: () => run(loadAutoBackupKey),
    saveAutoBackupKey: key => run(db => saveAutoBackupKey(db, key))
  };
}
