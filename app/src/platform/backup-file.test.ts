import { afterEach, expect, test } from 'vitest';
import { saveLargeFile } from './backup-file';

const g = globalThis as { Capacitor?: unknown };
afterEach(() => { delete g.Capacitor; });

async function* parts() { yield 'um'; yield 'dois'; yield 'três'; }

test('arquivo grande vai ao Android em partes, na ordem, e só depois pergunta onde salvar', async () => {
  const calls: unknown[] = [];
  let cancel = false;
  g.Capacitor = {
    isNativePlatform: () => true, getPlatform: () => 'android',
    Plugins: { BackupFile: {
      stage: async (o: unknown) => { calls.push(o); },
      save: async (o: unknown) => { calls.push(o); if (cancel) throw Object.assign(new Error('x'), { code: 'CANCELLED' }); }
    } }
  };
  expect(await saveLargeFile('fotos.json', parts())).toBe('saved');
  expect(calls).toEqual([
    { fileName: 'fotos.json', chunk: 'um', first: true },
    { fileName: 'fotos.json', chunk: 'dois', first: false },
    { fileName: 'fotos.json', chunk: 'três', first: false },
    { fileName: 'fotos.json', staged: true }
  ]);
  cancel = true;
  expect(await saveLargeFile('fotos.json', parts())).toBe('cancelled');
});
