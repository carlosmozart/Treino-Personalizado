import { describe, expect, it } from 'vitest';
import { exerciseOutlook, nextTime, upcomingDays } from './exercise-outlook';
import type { Plan, Workout } from './model';
import { REST_SLOT } from './rotation';
import { startSession } from './session-start';
import { setText } from './load';
import { planExercise, sampleData, samplePlan, workout } from './testing';

const KEY = 'supino reto';
const NOW = new Date(2026, 11, 23, 20); // quarta
const on = (date: string, name: string, sets: [number, number][], id = date): Workout => workout(date, name, sets, id);

describe('exercício em três linhas (KT09)', () => {
  it('compara a última com a anterior e guarda o recorde', () => {
    const w = [on('2026-12-01', 'Supino Reto', [[8, 50]]), on('2026-12-08', 'Supino Reto', [[10, 40]]), on('2026-12-15', 'Supino Reto', [[10, 42.5]])];
    const o = exerciseOutlook(w, KEY)!;
    expect(o.last).toMatchObject({ date: '2026-12-15', set: { reps: 10, weight: 42.5 } });
    expect(o.before).toMatchObject({ trend: 'up', set: { weight: 40 } });
    expect(o.record).toMatchObject({ label: 'Maior carga', date: '2026-12-01', set: { weight: 50 } });
  });

  it('assistido: menos ajuda é o recorde e é melhora', () => {
    const name = 'Barra Fixa Assistida';
    const o = exerciseOutlook([on('2026-12-01', name, [[8, 30]]), on('2026-12-08', name, [[8, 25]])], name.toLowerCase())!;
    expect(o.record).toMatchObject({ label: 'Menor ajuda', set: { weight: 25 } });
    expect(o.before?.trend).toBe('up');
  });

  it('por tempo vale o segundo, e série por repetições não entra na conta', () => {
    const time = (date: string, s: number): Workout => { const w = on(date, 'Prancha', [[s, 0]]); return { ...w, entries: [{ ...w.entries[0]!, mode: 'time' }] }; };
    const o = exerciseOutlook([on('2026-11-01', 'Prancha', [[90, 0]]), time('2026-12-01', 45), time('2026-12-08', 40)], 'prancha')!;
    expect(o.record).toMatchObject({ label: 'Maior tempo', set: { reps: 45 } });
    expect(o.before).toMatchObject({ trend: 'down', set: { reps: 45 } });
  });

  it('primeira vez não compara; sem registro, nada', () => {
    expect(exerciseOutlook([on('2026-12-01', 'Supino Reto', [[8, 50]])], KEY)!.before).toBeNull();
    expect(exerciseOutlook([], KEY)).toBeNull();
  });

  it('a próxima vez é a mesma sugestão que o treino abre', () => {
    const plan = samplePlan(() => [planExercise('e1', 'Supino Reto', { repMin: 8, repMax: 12, weight: 40 })]);
    const data = sampleData({ plans: { p1: plan }, activePlanId: 'p1', workouts: [{ ...on('2026-12-21', 'Supino Reto', [[12, 40], [12, 40], [12, 40]]), planId: 'p1', dayKey: 'SEG' }] });
    const next = nextTime(data, KEY, NOW)!;
    const ex = startSession(data, 'p1', 'SEG', NOW, 'x')!.exercises[0]!;
    expect(next.text).toContain(setText(ex, ex.sets.find(s => s.kind === 'work')!));
    expect(next.reason).toBe(ex.progression!.reason);
    expect(nextTime(data, 'remada', NOW)).toBeNull();
    expect(nextTime({ ...data, activePlanId: null }, KEY, NOW)).toBeNull();
  });

  // relatório de 24/12/2026: depois do treino, a próxima vez repetia a sugestão que ele já tinha cumprido
  it('conta o treino feito hoje', () => {
    const plan = samplePlan(() => [planExercise('e1', 'Supino Reto', { sets: 4, reps: 9, weight: 45 })]);
    const did = (date: string, reps: number[], weight: number): Workout => ({ ...on(date, 'Supino Reto', reps.map(r => [r, weight])), planId: 'p1', dayKey: 'QUA' });
    const data = sampleData({ plans: { p1: plan }, activePlanId: 'p1', workouts: [did('2026-12-16', [9, 9, 9, 9], 45), did('2026-12-23', [9, 9, 8, 8], 47.5)] });
    const next = nextTime(data, KEY, NOW)!;
    expect(next.reason).toBe('Mantém 47,5 kg: busque 9 reps em todas (última: 9 · 9 · 8 · 8).');
  });
  it('na semana, a data é a do próximo treino: a subida que espera sete dias já aparece', () => {
    const plan = samplePlan(k => (k === 'SEG' ? [planExercise('e1', 'Supino Reto', { sets: 3, reps: 10, weight: 40 })] : []));
    const data = sampleData({ plans: { p1: plan }, activePlanId: 'p1', workouts: [{ ...on('2026-12-21', 'Supino Reto', [[10, 40], [10, 40], [10, 40]]), planId: 'p1', dayKey: 'SEG' }] });
    expect(nextTime(data, KEY, NOW)!.reason).toMatch(/^\+2,5 kg/);
    expect(upcomingDays(data, NOW).find(d => d.day === 'SEG')!.date).toBe('2026-12-28');
  });
  it('na rotação, conta os descansos da volta', () => {
    const plan = { ...samplePlan(k => (k === 'SEG' || k === 'TER' ? [planExercise('e1', 'Supino Reto', { weight: 40 })] : [])), rotation: { perWeek: 3, order: ['SEG', 'TER', REST_SLOT] } } satisfies Plan;
    const data = sampleData({ plans: { p1: plan }, activePlanId: 'p1', workouts: [{ ...on('2026-12-23', 'Supino Reto', [[10, 40]]), planId: 'p1', dayKey: 'TER' }] });
    // feito hoje, amanhã é descanso, e a volta recomeça na sexta
    expect(upcomingDays(data, NOW)).toEqual([{ day: 'SEG', date: '2026-12-25' }, { day: 'TER', date: '2026-12-26' }]);
  });
});
