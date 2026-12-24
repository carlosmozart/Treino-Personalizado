import { expect, test } from 'vitest';
import { restorePreview } from './backup-restore';
import { restoreBackup } from './profile-view';
import { stampAll } from './sync';
import { samplePlan, sampleData, workout } from './testing';

const T = new Date(2026, 9, 1);

test('a prévia conta o que entra ao juntar e o que some ao substituir', () => {
  const both = workout('2026-10-01', 'Supino', [[10, 40]], 'a');
  const here = stampAll(sampleData({ workouts: [both, workout('2026-10-03', 'Remada', [[10, 40]], 'só-aqui')], water: { '2026-10-03': 500 } }), T);
  const file = stampAll(sampleData({
    workouts: [{ ...both, durationMin: 50 }, workout('2026-10-02', 'Rosca', [[10, 10]], 'só-no-arquivo')],
    plans: { p1: samplePlan(), p2: { ...samplePlan(), id: 'p2', name: 'Outro' } }
  }), new Date(2026, 9, 4));
  expect(restorePreview(here, file)).toEqual({
    file: { workouts: 2, plans: 2, from: '2026-10-01', to: '2026-10-02' },
    adds: { workouts: 1, plans: 1, others: 0 },
    updates: 1,
    loses: { workouts: 1, plans: 0, others: 1 }
  });
});

test('juntar o mesmo arquivo de novo não muda nada', () => {
  const d = stampAll(sampleData({ workouts: [workout('2026-10-01', 'Supino', [[10, 40]])] }), T);
  expect(restorePreview(d, structuredClone(d))).toMatchObject({ adds: { workouts: 0, plans: 0, others: 0 }, updates: 0, loses: { workouts: 0, plans: 0, others: 0 } });
});

test('substituir mantém a última versão vista neste aparelho', () => {
  const here = sampleData(), file = sampleData();
  here.meta.lastSeenVersion = '3.43.0';
  file.meta.lastSeenVersion = '3.20.0';
  expect(restoreBackup(here, file, T).data.meta.lastSeenVersion).toBe('3.43.0');
});
