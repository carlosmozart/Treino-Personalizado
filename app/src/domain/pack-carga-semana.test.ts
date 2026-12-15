// Carga pelos halteres que você tem (Y48), atividade e recuperação na semana (Y47) e mais de um
// treino numa data (Y49).
import { describe, expect, it } from 'vitest';
import { activityGroup } from './activities';
import { extrasOn, setDateExtras } from './date-extras';
import { weekStrip } from './home';
import { mergeAppData } from './sync';
import { remindersFor } from './reminders';
import { adjustWeights, lightenSession, startSession, swapExercise } from './session';
import { ownedLoads } from './stack';
import { planExercise, sampleData, samplePlan, workout } from './testing';

const now = new Date(2026, 9, 7, 10); // quarta
const DUMBBELLS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22.5, 25];

describe('Y48: carga pelos halteres que você tem', () => {
  const settings = { ...sampleData().settings, dumbbells: DUMBBELLS };

  it('só os exercícios com halteres andam nos halteres; a pilha do plano vem antes', () => {
    expect(ownedLoads('Rosca Direta (Halteres)', undefined, DUMBBELLS)).toEqual({ stack: DUMBBELLS, kind: 'halteres' });
    expect(ownedLoads('Supino Reto (Barra)', undefined, DUMBBELLS)).toBeNull();
    expect(ownedLoads('Rosca Direta (Halteres)', [5, 10], DUMBBELLS)).toEqual({ stack: [5, 10], kind: 'pilha' });
    expect(ownedLoads('Rosca Direta (Halteres)', undefined, [])).toBeNull();
  });

  it('a progressão sobe para o próximo halter, com o salto de verdade no motivo', () => {
    const last = workout('2026-09-28', 'Rosca Direta (Halteres)', [[12, 12], [12, 12], [12, 12]]);
    const plan = samplePlan(() => [planExercise('a', 'Rosca Direta (Halteres)', { sets: 3, reps: 12, repMin: 8, repMax: 12, weight: 12 })]);
    const s = startSession(sampleData({ plans: { p1: plan }, workouts: [last], settings }), 'p1', 'QUA', now, 's1')!;
    const ex = s.exercises[0]!;
    expect(ex.owned).toBe('halteres');
    expect(ex.sets.filter(x => x.kind === 'work').map(x => x.weight)).toEqual([14, 14, 14]);
    expect(ex.progression?.reason).toMatch(/^\+2 kg: 12 reps nas 3 séries/);
  });

  it('os botões, o treino mais leve e o back-off andam nos halteres', () => {
    const plan = samplePlan(() => [planExercise('a', 'Rosca Direta (Halteres)', { sets: 3, reps: 10, weight: 13 })]);
    const s = startSession(sampleData({ plans: { p1: plan }, settings }), 'p1', 'QUA', now, 's1')!;
    expect(s.exercises[0]!.sets[0]!.weight).toBe(12); // 13 não existe: o mais perto
    expect(adjustWeights(s, 0, 1).exercises[0]!.sets[0]!.weight).toBe(14);
    expect(adjustWeights(s, 0, -1).exercises[0]!.sets[0]!.weight).toBe(10);
    expect(lightenSession(s, 'carga', settings).exercises[0]!.sets[0]!.weight).toBe(10); // 10,8 → o halter abaixo
    const bo = samplePlan(() => [planExercise('a', 'Rosca Direta (Halteres)', { sets: 3, reps: 8, weight: 20, backoff: { percent: 80 } })]);
    const s2 = startSession(sampleData({ plans: { p1: bo }, settings }), 'p1', 'QUA', now, 's1')!;
    expect(s2.exercises[0]!.sets.map(x => x.weight)).toEqual([20, 16, 16]);
  });

  it('trocar por um exercício com halteres passa a andar nos halteres; a pilha da máquina não vai junto', () => {
    const plan = samplePlan(() => [planExercise('a', 'Rosca Scott (Máquina)', { sets: 3, reps: 10, weight: 30, stack: [10, 20, 30, 40] })]);
    const data = sampleData({ plans: { p1: plan }, settings });
    const s = startSession(data, 'p1', 'QUA', now, 's1')!;
    expect(s.exercises[0]!.stack).toEqual([10, 20, 30, 40]);
    const swapped = swapExercise(s, data, 0, 'Rosca Martelo (Halteres)').exercises[0]!;
    expect(swapped).toMatchObject({ stack: DUMBBELLS, owned: 'halteres' });
    const bar = swapExercise(s, data, 0, 'Rosca Direta (Barra)').exercises[0]!;
    expect(bar.stack).toBeUndefined();
  });
});

describe('Y47: atividade e recuperação separadas', () => {
  it('alongamento, yoga, sauna e massagem são recuperação', () => {
    expect(activityGroup({ kind: 'corrida' })).toBe('atividade');
    expect(activityGroup({ kind: 'sauna' })).toBe('recuperacao');
    expect(activityGroup({ kind: 'outra' })).toBe('atividade');
  });
});

describe('Y49: mais de um treino numa data', () => {
  it('marca, mostra na semana e tira; data que passou não muda', () => {
    const data = sampleData();
    const r = setDateExtras(data, '2026-10-11', 'p1', ['SEG', 'QUA', 'SEG'], now);
    expect(r.data.extraDays).toEqual({ '2026-10-11': { planId: 'p1', days: ['SEG', 'QUA'] } });
    expect(r.data.sync.changed['extra:2026-10-11']).toBeDefined();
    const week = weekStrip(r.data, now);
    const dom = week.find(d => d.date === '2026-10-11')!;
    expect(dom).toMatchObject({ planned: true, extras: ['Treino SEG', 'Treino QUA'] });
    expect(setDateExtras(data, '2026-10-01', 'p1', ['SEG'], now).data).toBe(data);
    const off = setDateExtras(r.data, '2026-10-11', 'p1', [], now).data;
    expect(off.extraDays).toBeUndefined();
    expect(off.sync.deleted['extra:2026-10-11']).toBeDefined();
  });

  it('só vale para o plano em que foi marcado e só com treinos que têm exercícios', () => {
    const data = setDateExtras(sampleData(), '2026-10-11', 'p1', ['SEG', 'DOM'], now).data;
    expect(extrasOn(data, 'p1', '2026-10-11')).toEqual(['SEG']); // domingo sem exercícios
    expect(extrasOn(data, 'outro', '2026-10-11')).toEqual([]);
  });

  it('o lembrete lembra num domingo sem treino e soma num dia com treino', () => {
    const plan = { ...samplePlan(), trainingTime: '12:15' };
    const extraDays = { '2026-10-11': { planId: 'p1', days: ['SEG' as const] }, '2026-10-08': { planId: 'p1', days: ['SAB' as const] } };
    const list = remindersFor(plan, { now: new Date(2026, 9, 7, 8), extraDays });
    expect(list.find(r => r.date === '2026-10-11')?.body).toBe('Hoje: Treino SEG');
    expect(list.find(r => r.date === '2026-10-08')?.body).toBe('Hoje: Treino QUI e depois Treino SAB');
  });

  it('a sincronização junta os treinos a mais dos dois aparelhos', () => {
    const a = setDateExtras(sampleData(), '2026-10-11', 'p1', ['SEG'], now).data;
    const b = setDateExtras(sampleData(), '2026-10-12', 'p1', ['QUA'], new Date(2026, 9, 7, 11)).data;
    expect(Object.keys(mergeAppData(a, b).extraDays ?? {}).sort()).toEqual(['2026-10-11', '2026-10-12']);
  });
});
