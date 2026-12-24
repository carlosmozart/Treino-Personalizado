import { afterEach, expect, test } from 'vitest';
import { autoBackupFailed, autoBackupSaved, updateCopyPlace, useAutoBackupStatus } from './auto-backup-status';
import { autoSaveBackupFile } from './backup-file';

const g = globalThis as { Capacitor?: unknown };
afterEach(() => { delete g.Capacitor; });

test('guarda o último sucesso mesmo quando a cópia seguinte falha', () => {
  autoBackupSaved(new Date('2026-12-20T12:00:00Z'));
  autoBackupFailed({ message: 'O aparelho está sem espaço para a cópia.' });
  expect(useAutoBackupStatus.getState()).toMatchObject({ savedAt: '2026-12-20T12:00:00.000Z', error: 'O aparelho está sem espaço para a cópia.' });
  autoBackupSaved(new Date('2026-12-21T12:00:00Z'));
  expect(useAutoBackupStatus.getState().error).toBeNull();
});

test('só a cópia com senha vai para Downloads, e só se o Android deixar', async () => {
  const sent: unknown[] = [];
  const android = (downloads: boolean) => {
    g.Capacitor = { isNativePlatform: () => true, Plugins: { BackupFile: {
      autoInfo: () => Promise.resolve({ downloads }), autoSave: (o: { place: string }) => { sent.push(o.place); return Promise.resolve(); }
    } } };
  };
  const place = async (locked: boolean) => { await updateCopyPlace(locked); return useAutoBackupStatus.getState().place; };
  android(true);
  expect([await place(false), await place(true)]).toEqual(['app', 'downloads']);
  await autoSaveBackupFile('a.json', '{}', false);
  await autoSaveBackupFile('a.json', '{}', true);
  expect(sent).toEqual(['app', 'downloads']);
  android(false);
  expect(await place(true)).toBe('app');
});
