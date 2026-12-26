import { expect, test } from 'vitest';
import { buildBackup, readBackup } from './backup';
import { exportPlan, readPlanFile } from './plan-share';
import { rotationSlots, rotationState } from './rotation';
import { fromPlanExercise } from './session-start';
import { planExercise, sampleData, workout } from './testing';
import { suggestTm, uses531 } from './wendler';

const date = '2026-10-15';

test('14 descansos não travam um plano antigo e são recusados na importação', () => {
  const p = sampleData().plans.p1!;
  p.rotation = { order: Array(14).fill('rest'), perWeek: 3 };
  expect(rotationSlots(p)).toContain('SEG');
  expect(rotationState(p, [])?.next).toBe('SEG');
  expect(readPlanFile(JSON.stringify(exportPlan(p, false)), date, String)).toHaveProperty('error');
});

test('Gravitron ignora TM antiga e não importa nem compartilha 5/3/1', () => {
  const data = sampleData(), p = data.plans.p1!;
  const ex = planExercise('g', 'Barra Fixa Assistida (Gravitron)', { weight: 30, tm: 30, wendler: true });
  p.days.SEG.exercises = [ex];
  expect(uses531(ex)).toBe(false);
  expect(suggestTm([], ex)).toBe(0);
  expect(fromPlanExercise(data, ex, date).sets.map(s => s.weight)).toEqual([30, 30, 30]);
  const file = exportPlan(p, true);
  const sent = file.plan.days.SEG.exercises[0]!;
  expect(sent.tm).toBeUndefined();
  expect(sent.wendler).toBeUndefined();
  Object.assign(sent, { tm: 30, wendler: true });
  const imported = readPlanFile(JSON.stringify(file), date, String);
  if ('error' in imported) throw new Error(imported.error);
  expect(imported.plan.days.SEG.exercises[0]?.tm).toBeUndefined();
  expect(imported.plan.days.SEG.exercises[0]?.wendler).toBeUndefined();
});

test('uma isometria recente não libera aumento depois de 73 dias sem repetições', () => {
  const ex = planExercise('s', 'Supino Reto', { weight: 40, reps: 12, repMin: 8, increment: 5 });
  const old = workout('2026-08-03', ex.name, [[12, 40], [12, 40], [12, 40]]);
  const recent = workout('2026-10-12', ex.name, [[10, 0]]);
  recent.entries[0]!.mode = 'time';
  const data = sampleData({ workouts: [old, recent] });
  expect(fromPlanExercise(data, ex, date).progression).toMatchObject({ weight: 40, pause: { days: 73 } });
});

test('o backup recupera a rotação com 14 descansos sem perder os exercícios', async () => {
  const data = sampleData();
  data.plans.p1!.rotation = { order: Array(14).fill('rest'), perWeek: 3 };
  const restored = await readBackup(JSON.stringify(buildBackup(data, '3.43.0')));
  if (restored.kind !== 'ok') throw new Error(restored.kind);
  expect(restored.data.plans.p1!.rotation?.order[0]).toBe('SEG');
  expect(restored.data.plans.p1!.days).toEqual(data.plans.p1!.days);
});
