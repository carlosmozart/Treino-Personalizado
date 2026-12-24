import { expect, test } from 'vitest';
import { PLAN_TEMPLATES, templateById } from './plan-templates';
import { groupOf, isCardioName } from './exercise-library';
import { emptyAppData, MAX_EXERCISES_PER_DAY, trainingDaysPerWeek } from '../domain/model';
import { seedPlan } from './seed-plan';
import { startSession } from '../domain/session';
import { addPlan } from '../domain/actions';
import { sampleData } from '../domain/testing';

const MONDAY = new Date(2026, 9, 5, 9);

test('cada modelo monta um plano válido, só com nomes da biblioteca e modo coerente', () => {
  const ids = new Set<string>();
  for (const t of PLAN_TEMPLATES) {
    expect(ids.has(t.id), t.id).toBe(false);
    ids.add(t.id);
    const plan = t.build('2026-10-05', 'p-x');
    expect(plan.id).toBe('p-x');
    expect(plan.createdAt).toBe('2026-10-05');
    expect(trainingDaysPerWeek(plan)).toBeGreaterThanOrEqual(3);
    for (const [k, day] of Object.entries(plan.days)) {
      expect(day.exercises.length, `${t.id} ${k}`).toBeLessThanOrEqual(MAX_EXERCISES_PER_DAY);
      expect(new Set(day.exercises.map(e => e.id)).size).toBe(day.exercises.length);
      // C4: nenhum modelo recomenda carga, nem o plano original
      for (const e of day.exercises) expect([e.weight, e.tm, e.wendler], `${t.id} ${e.name}`).toEqual([0, undefined, undefined]);
      if (t.id === 'default') continue; // plano original: nomes próprios
      for (const e of day.exercises) {
        expect(groupOf(e.name), e.name).not.toBeNull();
        expect(e.mode === 'cardio', e.name).toBe(isCardioName(e.name));
        expect(e.weight).toBe(0);
        if (e.mode === 'time') expect(e.seconds).toBeGreaterThan(0);
        if (e.mode === 'reps') expect(e.reps).toBeGreaterThan(0);
        if (e.mode === 'cardio') expect(e.minutes).toBeGreaterThan(0);
      }
    }
  }
});

test('o nome do dia leva o dia da semana, como no plano original', () => {
  const plan = templateById('superior-inferior')!.build('2026-10-05', 'p');
  expect(plan.days.SEG.name).toBe('Segunda: Superior A');
  expect(plan.days.QUA.exercises).toEqual([]);
  expect(trainingDaysPerWeek(plan)).toBe(4);
});

test('dois planos do mesmo modelo são independentes', () => {
  const t = templateById('corpo-inteiro')!;
  const a = t.build('2026-10-05', 'a');
  const b = t.build('2026-10-05', 'b');
  a.days.SEG.exercises[0]!.sets = 9;
  expect(b.days.SEG.exercises[0]!.sets).toBe(3);
  expect(a.days.SEX.exercises[0]!.sets).toBe(3); // SEG e SEX usam o mesmo treino A, sem compartilhar objetos
  const data = addPlan(sampleData(), a, MONDAY).data;
  expect(data.activePlanId).toBe('a');
});

test('todo exercício dos modelos (fora o cardio) tem grupo muscular: entra no equilíbrio e na troca pelo mesmo grupo', () => {
  const names = new Set<string>();
  for (const t of PLAN_TEMPLATES) {
    for (const day of Object.values(t.build('2026-10-23', 'x').days)) for (const e of day.exercises) names.add(e.name);
  }
  expect([...names].filter(n => !groupOf(n) && !isCardioName(n))).toEqual([]);
  expect(groupOf('Supino Articulado (Pegada Neutra)')).toBe('Peito');
  expect(groupOf('Mesa/Cadeira Flexora')).toBe('Pernas (Posterior/Glúteo)');
});

test('C4: o PPL do app original abre o primeiro treino sem carga e sem os dados de quem o escreveu', () => {
  const plan = templateById('default')!.build('2026-12-22', 'p');
  const data = addPlan(emptyAppData(), plan, MONDAY).data;
  const s = startSession(data, 'p', 'SEG', MONDAY, 's1')!;
  expect(s.exercises[0]!.name).toBe('Supino Declinado (Máquina)');
  expect(s.exercises.flatMap(e => e.sets.map(x => x.weight)).every(w => w === 0)).toBe(true);
  expect(plan.description).not.toMatch(/escoliose|joelho/);
  expect(plan.trainingTime).toBe('');
  // o plano de exemplo dos testes e da migração continua como era
  expect(seedPlan('2026-12-22').days.SEG.exercises[0]!.weight).toBe(40);
});
