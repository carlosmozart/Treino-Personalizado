// O backup do próprio Android, que guarda os dados do app na conta Google da pessoa. Vem bloqueado
// até ela aceitar (SystemBackupAgent, no APK). A resposta fica no Android, por aparelho, e não nos
// dados do app: é lá que o backup a consulta.
import { create } from 'zustand';
import { useErrorLog } from './error-log';
import { isNative } from './platform';

interface SystemBackupPlugin {
  get(): Promise<{ answered: boolean; allowed: boolean }>;
  set(o: { allowed: boolean }): Promise<void>;
}

const plugin = () => (isNative()
  ? (globalThis as { Capacitor?: { Plugins?: { SystemBackup?: SystemBackupPlugin } } }).Capacitor?.Plugins?.SystemBackup
  : undefined);

/** 'unavailable': na web, ou enquanto a resposta não foi lida. */
export type SystemBackupChoice = 'unavailable' | 'unanswered' | 'allowed' | 'denied';

export const useSystemBackup = create<{ choice: SystemBackupChoice }>(() => ({ choice: 'unavailable' }));

/** Os dados também vão para a conta Google? Os textos que dizem onde eles ficam dependem disto. */
export const useInGoogleBackup = () => useSystemBackup(s => s.choice === 'allowed');

export async function loadSystemBackup(): Promise<void> {
  const native = plugin();
  if (!native) return;
  try {
    const { answered, allowed } = await native.get();
    useSystemBackup.setState({ choice: !answered ? 'unanswered' : allowed ? 'allowed' : 'denied' });
  } catch (e) {
    useErrorLog.getState().report(e, 'Backup do Android');
  }
}

/** Devolve se a resposta foi guardada; se não foi, vale a anterior. */
export async function setSystemBackup(allowed: boolean): Promise<boolean> {
  const native = plugin();
  if (!native) return false;
  try {
    await native.set({ allowed });
    useSystemBackup.setState({ choice: allowed ? 'allowed' : 'denied' });
    return true;
  } catch (e) {
    useErrorLog.getState().report(e, 'Backup do Android');
    return false;
  }
}
