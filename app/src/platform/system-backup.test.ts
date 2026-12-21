import { afterEach, expect, test } from 'vitest';
import { loadSystemBackup, setSystemBackup, useSystemBackup } from './system-backup';

const g = globalThis as { Capacitor?: unknown };
afterEach(() => { delete g.Capacitor; useSystemBackup.setState({ choice: 'unavailable' }); });
const choice = () => useSystemBackup.getState().choice;

test('backup do Android: sem resposta, aceito e recusado; se não guardar, vale a resposta anterior', async () => {
  let state = { answered: false, allowed: false };
  let broken = false;
  g.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { SystemBackup: {
    get: async () => state,
    set: async ({ allowed }: { allowed: boolean }) => { if (broken) throw new Error('disco'); state = { answered: true, allowed }; }
  } } };
  await loadSystemBackup();
  expect(choice()).toBe('unanswered');
  expect(await setSystemBackup(true)).toBe(true);
  expect(choice()).toBe('allowed');
  broken = true;
  expect(await setSystemBackup(false)).toBe(false);
  expect(choice()).toBe('allowed');
  broken = false;
  expect(await setSystemBackup(false)).toBe(true);
  await loadSystemBackup();
  expect(choice()).toBe('denied');
});

test('na web não existe', async () => {
  await loadSystemBackup();
  expect(choice()).toBe('unavailable');
  expect(await setSystemBackup(true)).toBe(false);
});
