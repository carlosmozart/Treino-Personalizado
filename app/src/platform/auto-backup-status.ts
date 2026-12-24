// O que se sabe da cópia automática neste aparelho (KT03): onde fica, quando a última deu
// certo e se a mais recente falhou. Fica no aparelho, fora dos dados e dos backups.
import { create } from 'zustand';
import { canCopyToDownloads, type CopyPlace } from './backup-file';

const KEY = 'tp-copia-auto';

export interface AutoBackupStatus {
  /** Para onde vai a próxima; null enquanto não se sabe. */
  place: CopyPlace | null;
  /** Última cópia que deu certo (ISO). */
  savedAt: string | null;
  /** Por que a mais recente falhou; null quando deu certo. */
  error: string | null;
}

function read(): Pick<AutoBackupStatus, 'savedAt' | 'error'> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { savedAt?: unknown; error?: unknown };
    return {
      savedAt: typeof v.savedAt === 'string' && !Number.isNaN(Date.parse(v.savedAt)) ? v.savedAt : null,
      error: typeof v.error === 'string' ? v.error : null
    };
  } catch { return { savedAt: null, error: null }; }
}

export const useAutoBackupStatus = create<AutoBackupStatus>(() => ({ place: null, ...read() }));

function store(patch: Pick<AutoBackupStatus, 'savedAt' | 'error'>) {
  useAutoBackupStatus.setState(patch);
  try { localStorage.setItem(KEY, JSON.stringify(patch)); } catch { /* sem armazenamento: vale até fechar o app */ }
}

export const autoBackupSaved = (at: Date) => store({ savedAt: at.toISOString(), error: null });

export function autoBackupFailed(error: unknown) {
  store({ savedAt: useAutoBackupStatus.getState().savedAt, error: error instanceof Error && error.message ? error.message : String((error as { message?: unknown } | null)?.message ?? 'motivo desconhecido') });
}

/** Com senha e Android 10 ou mais novo, Downloads; senão, dentro do app. */
export async function updateCopyPlace(locked: boolean): Promise<void> {
  useAutoBackupStatus.setState({ place: locked && (await canCopyToDownloads()) ? 'downloads' : 'app' });
}
