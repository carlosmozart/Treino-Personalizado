// Backup automático (O11): depois de um treino, pesagem, mudança no plano ou outro registro, grava a
// cópia do dia, mantendo as 7 mais recentes. Sem senha, ela fica dentro do app; com senha, em
// Downloads/TreinoPersonalizado, que qualquer um abre. Desligável nas configurações.
import { buildBackup } from '../domain/backup';
import { encryptWithKey, type BackupKey } from '../domain/backup-crypto';
import { toDateKey } from '../domain/dates';
import type { AppData } from '../domain/model';

/** Mudam a toda hora ou são fáceis de refazer: sozinhos não pedem uma cópia nova. */
const MINOR = new Set(['water', 'settings']);

/** Algum registro mudou ou foi apagado, pelos carimbos da sincronização? */
function recordsChanged(prev: AppData, next: AppData): boolean {
  const differs = (a: Record<string, string> = {}, b: Record<string, string> = {}) =>
    Object.keys(b).some(k => a[k] !== b[k] && !MINOR.has(k.split(':')[0]!));
  return differs(prev.sync?.changed, next.sync?.changed) || differs(prev.sync?.deleted, next.sync?.deleted);
}

/** Houve treino, pesagem, plano ou outro registro novo (o que vale proteger)? */
export function worthAutoBackup(prev: AppData | null, next: AppData | null): boolean {
  if (!prev || !next || next === prev) return false;
  if (next.settings.autoBackup === false) return false;
  return recordsChanged(prev, next) || next.workouts.length > prev.workouts.length || next.profile.weighIns.length !== prev.profile.weighIns.length
    || next.profile.weighIns.at(-1)?.weight !== prev.profile.weighIns.at(-1)?.weight;
}

export const autoBackupName = (now: Date) => `treino-auto-${toDateKey(now)}.json`;

/** O arquivo da cópia; com a chave, cifrado no mesmo formato do backup com senha. */
export async function autoBackupContent(data: AppData, appVersion: string, now: Date, key: BackupKey | null): Promise<string> {
  const backup = buildBackup(data, appVersion, now);
  return JSON.stringify(key ? await encryptWithKey(backup, key, appVersion) : backup);
}

interface Deps {
  subscribe(listener: (next: AppData | null, prev: AppData | null) => void): void;
  /** `locked`: o conteúdo saiu com senha. */
  save(fileName: string, content: string, locked: boolean): Promise<void>;
  /** A chave da senha, se houver. Se a leitura falha, a cópia não é gravada (nunca sai sem senha por engano). */
  loadKey(): Promise<BackupKey | null>;
  onError(error: unknown): void;
  onSaved?(at: Date): void;
  appVersion: string;
  delayMs?: number;
}

export function startAutoBackup({ subscribe, save, loadKey, onError, onSaved, appVersion, delayMs = 3000 }: Deps) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: AppData | null = null;
  const off = () => latest?.settings.autoBackup === false;
  subscribe((next, prev) => {
    latest = next;
    if (off()) clearTimeout(timer);
    if (!worthAutoBackup(prev, next)) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const data = latest;
      if (!data || off()) return;
      const now = new Date();
      loadKey()
        // desligado enquanto a cópia era preparada: não grava
        .then(async key => {
          const content = await autoBackupContent(data, appVersion, now, key);
          if (off()) return;
          await save(autoBackupName(now), content, !!key);
          onSaved?.(now);
        })
        .catch(onError);
    }, delayMs);
  });
}
