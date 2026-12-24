import { expect, test, vi } from 'vitest';
import { createPersister } from './persister';

test('agrupa toques seguidos numa gravação e grava a última versão', async () => {
  vi.useFakeTimers();
  const writes: number[] = [];
  const p = createPersister<number>(async v => { writes.push(v); }, { delay: 100 });
  p.schedule(1); p.schedule(2); p.schedule(3);
  expect(p.pending).toBe(true);
  await vi.advanceTimersByTimeAsync(100);
  expect(writes).toEqual([3]);
  expect(p.pending).toBe(false);
  vi.useRealTimers();
});

test('nunca grava em paralelo; o que chega durante a gravação vai em seguida', async () => {
  let active = 0, maxActive = 0;
  const writes: number[] = [];
  let release!: () => void;
  const p = createPersister<number>(async v => {
    active++; maxActive = Math.max(maxActive, active);
    if (v === 1) await new Promise<void>(r => { release = r; });
    writes.push(v); active--;
  }, { delay: 10_000 });
  p.schedule(1);
  const first = p.flush();
  await Promise.resolve();
  p.schedule(2);
  const second = p.flush();
  release();
  await Promise.all([first, second]);
  expect(writes).toEqual([1, 2]);
  expect(maxActive).toBe(1);
});

test('erro na gravação é avisado e não trava as próximas', async () => {
  const errors: unknown[] = [];
  const writes: number[] = [];
  const p = createPersister<number>(async v => { if (v === 1) throw new Error('disco cheio'); writes.push(v); }, { onError: e => errors.push(e) });
  p.schedule(1); await p.flush();
  p.schedule(2); await p.flush();
  expect(errors).toHaveLength(1);
  expect(writes).toEqual([2]);
});

test('o que falhou continua pendente e é gravado sozinho depois, sem outra mudança', async () => {
  vi.useFakeTimers();
  let broken = true;
  let saved = 0;
  const writes: number[] = [];
  const p = createPersister<number>(async v => { if (broken) throw new Error('sem espaço'); writes.push(v); }, { delay: 10, retryDelay: 100, onSaved: () => { saved++; } });
  p.schedule(1);
  await vi.advanceTimersByTimeAsync(10);
  expect(p.pending).toBe(true);
  expect(p.failure?.error).toBeInstanceOf(Error);
  await vi.advanceTimersByTimeAsync(100); // segunda falha: a próxima espera dobra
  broken = false;
  await vi.advanceTimersByTimeAsync(199);
  expect(writes).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(writes).toEqual([1]);
  expect([p.pending, p.failure, saved]).toEqual([false, null, 1]);
  vi.useRealTimers();
});

test('uma versão mais nova que chega durante a falha não é trocada pela antiga', async () => {
  let fail!: () => void;
  const writes: number[] = [];
  const p = createPersister<number>(async v => { if (v === 1) await new Promise<void>((_, no) => { fail = () => no(new Error('caiu')); }); writes.push(v); }, { delay: 10_000 });
  p.schedule(1);
  const first = p.flush();
  await Promise.resolve();
  p.schedule(2);
  fail();
  await first;
  await p.flush();
  expect(writes).toEqual([2]);
});

test('exclusive espera a gravação em curso e segura as seguintes; a última versão vence', async () => {
  const log: string[] = [];
  const p = createPersister<string>(async v => { log.push(v); }, { delay: 10_000 });
  p.schedule('antes');
  void p.flush();
  const result = p.exclusive(async () => {
    log.push('conclusão');
    p.schedule('velho');
    void p.flush();
    await Promise.resolve();
    p.schedule('novo');
    return 42;
  });
  expect(await result).toBe(42);
  await p.flush();
  expect(log).toEqual(['antes', 'conclusão', 'novo']);
  await expect(p.exclusive(() => Promise.reject(new Error('caiu')))).rejects.toThrow('caiu');
  p.schedule('depois'); await p.flush();
  expect(log.at(-1)).toBe('depois');
});
