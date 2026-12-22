import { describe, expect, test } from 'vitest';
import { PLAN_TEMPLATES } from '../data/plan-templates';
import { addPlan } from './actions';
import { mergeExercises, undoMerge } from './exercise-merge';
import { loadStep, stepButtons } from './load-step';
import { setLoadStep } from './load-step-save';
import { emptyAppData, type AppData, type Plan, type Workout } from './model';
import { exportPlan, readPlanFile } from './plan-share';
import { initialSets } from './session-start';

const now = new Date('2026-12-21T12:00:00');
const base = (): AppData => ['p1', 'p2'].reduce((d, id) => addPlan(d, PLAN_TEMPLATES[0]!.build('2026-12-01', id), now).data, emptyAppData());
const all = (p: Plan) => Object.values(p.days).flatMap(d => d.exercises);
const first = (d: AppData) => all(d.plans.p1!).find(e => e.mode === 'reps' && !e.name.includes('Barra'))!;

describe('Y63: passo da carga por exercício', () => {
  test('vale para o exercício em todos os planos e só para ele; Auto volta ao de sempre', () => {
    const d0 = base(), { name } = first(d0);
    const d1 = setLoadStep(d0, name, 7.5, now).data;
    for (const id of ['p1', 'p2']) for (const e of all(d1.plans[id]!)) expect(e.increment ?? 0).toBe(e.name === name ? 7.5 : 0);
    expect(loadStep(name.toUpperCase(), null, d1.settings)).toBe(7.5);
    const d2 = setLoadStep(d1, name, null, now).data;
    expect(loadStep(name, all(d2.plans.p1!).find(e => e.name === name), d2.settings)).toBeUndefined();
  });

  test('zero, negativo, acima do limite e não número não gravam', () => {
    const d = base(), { name } = first(d);
    for (const bad of [0, -5, 51, NaN]) expect(setLoadStep(d, name, bad, now).data).toBe(d);
  });

  test('a escolha antiga, só no plano, continua valendo; a do exercício vem antes', () => {
    expect(loadStep('Leg Press', { increment: 5 }, {})).toBe(5);
    expect(loadStep('Leg Press', { increment: 5 }, { exerciseSteps: { 'leg press': 10 } })).toBe(10);
    expect(loadStep('Leg Press', { increment: 0 }, {})).toBeUndefined();
  });

  test('a sugestão de subir usa o passo do exercício, mesmo num plano que não o tem', () => {
    const w: Workout = { id: 'w', date: '2026-12-01', source: 'app', entries: [{ key: 'leg press', name: 'Leg Press', mode: 'reps', sets: [1, 2, 3].map(() => ({ reps: 12, weight: 100, kind: 'work' as const })) }] };
    const d: AppData = { ...emptyAppData(), workouts: [w] };
    const plan = { sets: 3, reps: 12, repMin: 8, repMax: 12, weight: 100 };
    const weight = (x: AppData) => initialSets(x, 'Leg Press', 'reps', plan, '2026-12-21').sets[0]!.weight;
    expect(weight(d)).toBe(102.5);
    expect(weight(setLoadStep(d, 'Leg Press', 10, now).data)).toBe(110);
  });

  test('juntar exercícios leva o passo, sem trocar o do que fica; desfazer volta', () => {
    const d = setLoadStep(emptyAppData(), 'Leg 45', 10, now).data;
    const { result, undo } = mergeExercises(d, 'Leg 45', 'Leg Press', now);
    expect(result.data.settings.exerciseSteps).toEqual({ 'leg press': 10 });
    expect(undoMerge(result.data, undo, now).data.settings.exerciseSteps).toEqual({ 'leg 45': 10 });
    expect(mergeExercises(setLoadStep(d, 'Leg Press', 5, now).data, 'Leg 45', 'Leg Press', now).result.data.settings.exerciseSteps).toEqual({ 'leg press': 5 });
  });

  test('plano compartilhado: o passo vai junto e Auto continua Auto (virava 0,5 kg)', () => {
    const d = base(), { name } = first(d);
    const back = (x: AppData) => {
      const r = readPlanFile(JSON.stringify(exportPlan(x.plans.p1!, true)), '2026-12-21', p => p);
      if ('error' in r) throw new Error(r.error);
      return all(r.plan).find(e => e.name === name)!.increment;
    };
    const chosen = setLoadStep(d, name, 15, now).data;
    expect(back(chosen)).toBe(15);
    expect(back(setLoadStep(chosen, name, null, now).data)).toBeUndefined();
  });

  test('botões: um e dois passos para cada lado, sem erro de ponto flutuante', () => {
    expect(stepButtons(1.25)).toEqual([-2.5, -1.25, 1.25, 2.5]);
    expect(stepButtons(1.1)).toEqual([-2.2, -1.1, 1.1, 2.2]);
  });
});
