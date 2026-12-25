// @vitest-environment node
// KT15: o pedido ao motor em Kotlin e as respostas deste, que o EngineCompareTest do Android repete.
// Mudou de propósito? `npx vitest run domain/engine-compare -u`.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { DAY_KEYS } from './ai-plan';
import { compareEngines, engineAnswers, engineAsk, engineLines } from './engine-compare';
import type { AppData } from './model';
import { drawCases, dataOf } from './testing-contract';

// o pedido leva o fuso: o arquivo sai igual em qualquer máquina
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env, zone = env.TZ;
beforeAll(() => { env.TZ = 'America/Sao_Paulo'; });
afterAll(() => { if (zone === undefined) delete env.TZ; else env.TZ = zone; });

const NOW = new Date('2026-10-15T13:00:00.000Z');

/** Vários casos sorteados juntos num app só, com um plano ativo e ajustes de todo tipo. */
function appOf(seed: number): AppData {
  const all = drawCases(24, seed).flatMap(c => (c.kind === 'abertura' ? [dataOf(c, c.history).data] : []));
  const data = all[0]!, plan = data.plans.p1!;
  DAY_KEYS.forEach((day, i) => {
    plan.days[day].exercises = all.slice(i * 3, i * 3 + 3).flatMap((d, j) => d.plans.p1!.days.SEG.exercises.map(ex => ({ ...ex, id: `${day}-${j}-${ex.id}` })));
  });
  data.workouts = all.flatMap((d, i) => d.workouts.map((w, j) => ({
    ...w, id: `t${i}-${j}`, dayKey: DAY_KEYS[i % 7]!, entries: w.entries.map(e => ({ ...e, ...(e.slot ? { slot: `${DAY_KEYS[i % 7]}-${i % 3}-${e.slot}` } : {}) })),
    ...(j % 4 ? {} : { form: { sono: 1 + (i % 5), dor: 5 - (i % 5) } })
  }))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  data.profile = { ...data.profile, sex: 'feminino', birthdate: '1990-10-15', waterGoalMl: 2500, weightGoal: { startWeight: 82, targetWeight: 74, startedAt: '2026-09-01', checkpoints: { 25: '2026-10-14' } }, weighIns: [{ date: '2026-09-20', weight: 81.4 }, { date: '2026-10-05', weight: 80.2 }, { date: '2026-10-14', weight: 80 }] };
  data.checkins = Object.fromEntries(data.workouts.map(w => [w.date, { dayKey: w.dayKey ?? null }]));
  // o que o calendário, o XP e o modo RPG leem
  data.moves = { '2026-10-16': { planId: 'p1', day: null, to: '2026-10-18' }, '2026-10-18': { planId: 'p1', day: 'SEX', from: '2026-10-16' } };
  data.dayNotes = { '2026-10-13': { reason: 'doente', text: 'texto que não sai da página' } };
  data.extraDays = { '2026-10-17': { planId: 'p1', days: ['SEG', 'QUA'] } };
  data.activities = { a1: { id: 'a1', date: '2026-10-11', kind: 'corrida', minutes: 30 } };
  data.water = { '2026-10-15': 500 };
  const checkinXP = Object.fromEntries(Object.keys(data.checkins).map((d, i) => [d, i % 3 ? { amount: 100, full: true } : { amount: 50, full: false }]));
  data.gamification = {
    ...data.gamification, baseXP: 300, checkinXP, totalXP: 300 + Object.values(checkinXP).reduce((n, r) => n + r.amount, 0), longestStreak: 9,
    freeMealRewards: { '2026-10-04': true }, birthdayGreeted: { 2025: true }, nightCheckins: { '2026-10-01': true }, activatedPlans: { p1: true }, achievements: { first_checkin: '2026-08-01' }
  };
  data.rpg = { enabled: true, theme: 'classico', path: [{ classId: 'mago', at: '2026-09-10T12:00:00.000Z' }], points: { for: 2 }, celebrated: { classId: 'mago', level: 1 } };
  // a hora do fim, ou só a da última série
  const recent = data.workouts.at(-1)!, before = data.workouts.at(-2)!;
  recent.endedAt = `${recent.date}T21:30:00.000Z`;
  delete before.endedAt;
  before.entries[0]!.sets[0]!.at = `${before.date}T11:15:30.250Z`;
  data.settings = {
    ...data.settings, autoWarmup: true, warmupRamp: [{ pct: 70, reps: 4 }, { pct: 50, reps: 6 }], volumeWarmup: true, volumeBodyweight: true, weekStart: 'dom', weeklySetTargets: { Peito: { min: 4, max: 6 } }, deloadEvery: 8,
    barWeights: { w: 8 }, exerciseBars: { 'agachamento livre': 'feminina' }, exerciseSteps: { 'barra fixa': 1.25 }, plates: [20, 10, 5, 1.25], dumbbells: [6, 8, 10, 14, 20, 26, 32]
  };
  return data;
}

test('o pedido e as respostas que o Android repete', async () => {
  const data = appOf(3), ask = engineAsk(data, NOW);
  // ações com lista e com nulo atravessam a ponte
  ask.rewards.push({ now: NOW.getTime(), actions: [['a mais', '2026-10-15', ['TER', 'SEX']], ['falta', '2026-10-13', null], ['classe', 'bruxo']] });
  ask.plans.push({ now: NOW.getTime(), plan: null, actions: [['do zero', 'Novo', ['TER', 'SEX'], false], ['por', 'TER', 'Remo', null, 12], ['mudar', 'TER', 'n1', { finisher: { technique: 'drop', sets: 1 }, toFailure: [1, 2], backoff: { percent: 70 }, stack: [10, 17.5], tip: null }], ['abrir', 'p1'], ['dia', 'SEG', { note: 'com calma', second: 'QUA' }]] });
  const answers = engineAnswers(data, ask);
  expect(ask.openings.length).toBeGreaterThan(30);
  expect(data.workouts.length).toBeGreaterThan(60);
  expect(JSON.stringify(ask)).not.toContain('não sai da página');
  expect(answers.rewards[2]!.passos.filter(p => p.startsWith('salvar')).length).toBeGreaterThan(9);
  expect(answers.plans.at(-1)!.passos).toEqual(['do zero: feito', 'por: feito', 'mudar: feito', 'dia: feito']);
  expect(answers.plans.flatMap(p => p.passos).some(p => p.startsWith('levar: feito'))).toBe(true);
  await expect(`${JSON.stringify({ ask, answers })}\n`).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/motor.json');
});

test('igual, nada a dizer; diferente, o tipo e onde', () => {
  const data = appOf(3), ask = engineAsk(data, NOW), ours = engineAnswers(data, ask);
  // a resposta do Android passa pela ponte como texto, com os campos em outra ordem
  const theirs = JSON.parse(JSON.stringify(ours), (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)) as typeof ours;
  const same = compareEngines(data, ask, ours, theirs);
  expect(same).toMatchObject({ kinds: {}, details: [] });
  expect(engineLines(same)).toEqual([`${same.compared} respostas comparadas, 0 diferentes`]);
  theirs.openings[0]![0]!.sets[0] = '1x1';
  theirs.measures[2]![0]!.volume += 1;
  theirs.measures.pop();
  (theirs.queries.recuperacao as { percent: number }[])[0]!.percent = 1;
  (theirs.queries.mapa as string[]).pop();
  theirs.rewards[0]!.inicio[2] = 'outra sequência';
  theirs.rewards[1]!.saldo.pop();
  theirs.plans[0]!.planos[0] = 'outro plano';
  theirs.exchange[0] = theirs.exchange[0]!.replace('"loads":true', '"loads":false');
  const diff = compareEngines(data, ask, ours, theirs);
  expect(diff.kinds).toMatchObject({ séries: 1 });
  expect(diff.kinds.volume).toBe(2);
  expect(diff.kinds.recuperacao).toBe(1);
  // falta uma semana: o total e a linha dela
  expect(diff.kinds.mapa).toBe(2);
  expect(diff.kinds['recompensas: inicio']).toBe(1);
  expect(diff.kinds['recompensas: saldo']).toBe(2);
  expect(diff.kinds['planos: planos']).toBe(1);
  expect(diff.kinds['arquivos: plano sai']).toBe(1);
  expect(diff.details[0]).toContain('Kotlin: [1x1');
  // as linhas de sempre não citam exercício nem carga
  expect(engineLines(diff)[0]).toMatch(/^\d+ respostas comparadas, \d+ diferentes: séries 1, volume 2/);
});

test('resposta fora do formato não derruba: tudo conta como diferente', () => {
  const data = appOf(3), ask = engineAsk(data, NOW), ours = engineAnswers(data, ask);
  expect(Object.keys(compareEngines(data, ask, ours, {} as typeof ours).kinds)).toContain('séries');
});
