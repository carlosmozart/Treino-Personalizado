// Arquivos fictícios de cada formato que o app já gravou (KT03.6). Não os regrave: provam que os
// backups que as pessoas têm guardados continuam abrindo, também no leitor Kotlin quando existir.
import { expect, test } from 'vitest';
import { backupFileProblem, buildBackup, readBackup } from './backup';
import { restorePreview } from './backup-restore';
import { mergeBackup, restoreBackup } from './profile-view';
import { sampleData, workout } from './testing';
import v1 from './legacy/real-backup-2.21.1.json?raw';
import v2Locked from './fixtures/backup-v2-com-senha.json?raw';
import v3 from './fixtures/backup-v3.json?raw';
import v3Locked from './fixtures/backup-v3-com-senha.json?raw';

const PASSWORD = 'coração João 1';
const open = async (text: string, password?: string) => {
  const r = await readBackup(text, password);
  if (r.kind !== 'ok') throw new Error(r.kind === 'invalid' ? r.reason : r.kind);
  return r;
};

test('v1 e v1 com senha (envelope v2) dão os mesmos dados', async () => {
  const plain = await open(v1), locked = await open(v2Locked, PASSWORD);
  expect(plain.source).toBe('legacy');
  expect(locked.data.workouts).toEqual(plain.data.workouts);
  expect(locked.data.plans).toEqual(plain.data.plans);
});

test('v3 e v3 com senha dão os mesmos dados, com acentos, exclusões e o treino de um plano apagado', async () => {
  const plain = await open(v3), locked = await open(v3Locked, PASSWORD);
  expect(locked.data).toEqual(plain.data);
  expect(plain.data.plans.p1!.name).toBe('Força & Saúde — ação');
  expect(plain.data.workouts.map(w => w.planId)).toEqual(['p1', 'plano-apagado']);
  expect(plain.data.sync.deleted['workout:apagado']).toBeTruthy();
  expect((await readBackup(v3Locked, 'coracao Joao 1')).kind).not.toBe('ok');
});

test('exportar em A e restaurar em B: os mesmos registros e as mesmas exclusões, substituindo ou juntando', async () => {
  const a = (await open(v3)).data;
  const text = JSON.stringify(buildBackup(a, 't'));
  expect(await backupFileProblem(text, a)).toBeNull();
  expect(text).not.toMatch(/tp-fotos|"session"/);
  const file = (await open(text)).data;
  const b = sampleData({ workouts: [workout('2026-12-18', 'Rosca', [[10, 10]], 'só-em-b'), workout('2026-12-10', 'Supino', [[1, 1]], 'apagado')] });
  const same = ({ sync: _s, ...rest }: typeof a) => rest;

  const replaced = restoreBackup(b, file, new Date()).data;
  expect(same(replaced)).toEqual(same(a));
  expect(replaced.sync.deleted).toEqual(a.sync.deleted);

  expect(restorePreview(b, file).adds.workouts).toBe(2);
  const merged = mergeBackup(b, file).data;
  // o que A apagou não volta por estar em B
  expect(merged.workouts.map(w => w.id)).toEqual(['w1', 'w2', 'só-em-b']);
});

test('conferir o arquivo pega o que o app não abriria', async () => {
  const a = (await open(v3)).data;
  expect(await backupFileProblem(JSON.stringify(buildBackup({ ...a, water: { 'ontem': 1 } }, 't')), a)).toMatch(/água/);
  expect(await backupFileProblem(JSON.stringify(buildBackup({ ...a, workouts: [] }, 't')), a)).toMatch(/não tem todos/);
  expect(await backupFileProblem(v3Locked, a, 'outra senha')).not.toBeNull();
});
