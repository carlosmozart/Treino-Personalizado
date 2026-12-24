import { expect, test, vi } from 'vitest';
import { autoBackupName, startAutoBackup, worthAutoBackup } from './auto-backup';
import { createBackupKey } from '../domain/backup-crypto';
import { readBackup } from '../domain/backup';
import { sampleData, workout } from '../domain/testing';
import type { AppData } from '../domain/model';

test('só treino novo ou pesagem nova disparam, e respeita o desligado', () => {
  const a = sampleData();
  const b = { ...a, workouts: [workout('2026-10-07', 'Supino', [[10, 40]])] };
  expect(worthAutoBackup(a, b)).toBe(true);
  expect(worthAutoBackup(a, { ...a, water: { '2026-10-07': 250 } })).toBe(false);
  expect(worthAutoBackup(a, { ...a, profile: { ...a.profile, weighIns: [{ date: '2026-10-07', weight: 90 }] } })).toBe(true);
  expect(worthAutoBackup(a, { ...b, settings: { ...b.settings, autoBackup: false } })).toBe(false);
  expect(worthAutoBackup(null, b)).toBe(false);
  expect(autoBackupName(new Date(2026, 9, 7))).toBe('treino-auto-2026-10-07.json');
});

test('grava uma vez depois da espera, com os dados mais recentes', async () => {
  vi.useFakeTimers();
  let listener: (n: AppData | null, p: AppData | null) => void = () => undefined;
  const save = vi.fn(() => Promise.resolve());
  startAutoBackup({ subscribe: l => { listener = l; }, save, loadKey: () => Promise.resolve(null), onError: () => undefined, appVersion: 't', delayMs: 100 });
  const a = sampleData();
  const b = { ...a, workouts: [workout('2026-10-07', 'Supino', [[10, 40]])] };
  const c = { ...b, workouts: [...b.workouts, workout('2026-10-07', 'Remada', [[10, 40]])] };
  listener(b, a);
  listener(c, b);
  await vi.advanceTimersByTimeAsync(150);
  expect(save).toHaveBeenCalledTimes(1);
  expect(JSON.parse((save.mock.calls[0] as unknown as [string, string])[1]).data.workouts).toHaveLength(2);
  vi.useRealTimers();
});

test('mudança no plano ou em outro registro pede cópia; água e ajustes, não', () => {
  const a = sampleData();
  const stamp = (changed: Record<string, string>, deleted: Record<string, string> = {}): AppData =>
    ({ ...a, sync: { ...a.sync, changed: { ...a.sync.changed, ...changed }, deleted: { ...a.sync.deleted, ...deleted } } });
  const t = '2026-12-21T10:00:00.000Z';
  expect(worthAutoBackup(a, stamp({ 'plan:p1': t }))).toBe(true);
  expect(worthAutoBackup(a, stamp({ 'dose:d1': t }))).toBe(true);
  expect(worthAutoBackup(a, stamp({}, { 'workout:w1': t }))).toBe(true);
  expect(worthAutoBackup(a, stamp({ 'water:2026-12-21': t, settings: t }))).toBe(false);
});

test('com senha, a cópia sai cifrada e abre com ela; sem conseguir ler a chave, nada é gravado', async () => {
  const key = await createBackupKey('segredo', 100_000);
  const a = sampleData();
  const b = { ...a, workouts: [workout('2026-10-07', 'Supino', [[10, 40]])] };
  const run = async (loadKey: () => Promise<typeof key | null>) => {
    let listener: (n: AppData | null, p: AppData | null) => void = () => undefined;
    const done = vi.fn<(content: string | Error) => void>();
    startAutoBackup({ subscribe: l => { listener = l; }, save: async (_n, content) => done(content), loadKey, onError: e => done(e as Error), appVersion: 't', delayMs: 0 });
    listener(b, a);
    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    return done.mock.calls[0]![0];
  };
  const content = await run(() => Promise.resolve(key)) as string;
  expect(content).not.toContain('Supino');
  expect((await readBackup(content)).kind).toBe('needs-password');
  expect(await readBackup(content, 'segredo')).toMatchObject({ kind: 'ok', data: { workouts: [{ date: '2026-10-07' }] } });
  expect(await run(() => Promise.reject(new Error('banco')))).toBeInstanceOf(Error);
});

test('desligar durante a espera, ou enquanto a senha é lida, cancela a cópia', async () => {
  vi.useFakeTimers();
  let listener: (n: AppData | null, p: AppData | null) => void = () => undefined;
  let key: (k: null) => void = () => undefined;
  const save = vi.fn(() => Promise.resolve());
  startAutoBackup({ subscribe: l => { listener = l; }, save, loadKey: () => new Promise(ok => { key = ok; }), onError: () => undefined, appVersion: 't', delayMs: 100 });
  const a = sampleData();
  const b = { ...a, workouts: [workout('2026-10-07', 'Supino', [[10, 40]])] };
  const off = { ...b, settings: { ...b.settings, autoBackup: false } };
  listener(b, a); listener(off, b);
  await vi.advanceTimersByTimeAsync(150);
  listener(b, a);
  await vi.advanceTimersByTimeAsync(150);
  listener(off, b);
  key(null);
  await vi.advanceTimersByTimeAsync(150);
  expect(save).not.toHaveBeenCalled();
  vi.useRealTimers();
});

test('avisa quando a cópia deu certo e quando falhou', async () => {
  let listener: (n: AppData | null, p: AppData | null) => void = () => undefined;
  const results: string[] = [];
  const save = vi.fn().mockRejectedValueOnce(new Error('cheio')).mockResolvedValueOnce(undefined);
  startAutoBackup({ subscribe: l => { listener = l; }, save, loadKey: () => Promise.resolve(null), onError: e => results.push((e as Error).message), onSaved: () => results.push('ok'), appVersion: 't', delayMs: 0 });
  const a = sampleData();
  const b = { ...a, workouts: [workout('2026-10-07', 'Supino', [[10, 40]])] };
  listener(b, a); await vi.waitFor(() => expect(results).toEqual(['cheio']));
  listener(b, a); await vi.waitFor(() => expect(results).toEqual(['cheio', 'ok']));
});
