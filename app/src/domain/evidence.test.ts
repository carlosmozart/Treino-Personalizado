// KT06: o que conta como evidência para a próxima carga (B1 a B6 da auditoria).
import { describe, expect, it } from 'vitest';
import { answerPause, fromPlanExercise, initialSets, repeatSession } from './session';
import { bestE1rm, recordKinds } from './strength';
import { repRecords } from './strength-levels';
import { bestsBefore } from './set-records';
import { previousWorkSets } from './set-compare';
import { bestSet, compareWithLast, describeEntry, entryVolume, sessionsOf } from './workouts';
import { setLabels } from './workout-card';
import { workoutAsText } from './workout-text';
import { MIN_DAYS_BETWEEN_UPS, RETURN_DAYS } from './progression';
import { rewardToast } from '../ui/reward-messages';
import { planExercise, sampleData, samplePlan, workout } from './testing';
import type { PlanTarget } from './session';
import type { PlanExercise, Workout, WorkoutSet } from './model';

const BENCH = 'Supino Reto', GRAV = 'Barra Fixa Assistida (Gravitron)', PULL = 'Barra Fixa';
const target = { sets: 3, reps: 12, weight: 30, repMin: 8, repMax: 12, increment: 5 };
const log = (name: string, kg: number, date = '2026-10-01', reps = 12, n = 3) => workout(date, name, Array(n).fill([reps, kg]) as [number, number][]);
const on = (w: Workout, patch: Partial<WorkoutSet>): Workout => ({ ...w, entries: w.entries.map(e => ({ ...e, sets: e.sets.map(s => ({ ...s, ...patch })) })) });
const next = (w: Workout[], extra: Omit<Partial<PlanExercise>, 'increment'> & { linear?: boolean; increment?: number | undefined } = {}, date = '2026-10-15') =>
  initialSets(sampleData({ workouts: w }), w[0]!.entries[0]!.name, 'reps', { ...target, ...extra } as PlanTarget, date).progression!;

describe('B1: treino mais leve não é base', () => {
  const normal = log(BENCH, 40, '2026-10-01', 10), light: Workout = { ...log(BENCH, 35, '2026-10-12', 10), light: 'carga' };
  it('volta aos 40 kg, também depois de deload', () => {
    expect(next([normal, light])).toMatchObject({ kind: 'keep', weight: 40 });
    expect(next([normal, { ...light, light: undefined, deload: true } as unknown as Workout]).weight).toBe(40);
  });
  it('dias com a carga e estagnação ignoram o dia leve', () => {
    expect(next([log(BENCH, 40, '2026-10-01'), log(BENCH, 40, '2026-10-12'), light])).toMatchObject({ kind: 'up', weight: 45 });
    const low = ['01', '05', '09'].map(d => log(BENCH, 40, `2026-10-${d}`, 7));
    expect(next([low[0]!, low[1]!, light, low[2]!]).kind).toBe('deload');
    expect(next([low[0]!, low[1]!, { ...log(BENCH, 40, '2026-10-10', 7), light: 'series' }]).kind).toBe('keep');
  });
  it('o treino normal seguinte se compara com o último normal; o histórico guarda os dois', () => {
    const after = log(BENCH, 40, '2026-10-15', 10), all = [normal, light, after];
    expect(compareWithLast(all, after, after.entries[0]!)!.trend).toBe('same');
    expect(previousWorkSets(all, after.entries[0]!.key, after)![0]!.weight).toBe(40);
    expect(compareWithLast([light, after], after, after.entries[0]!)!.trend).toBe('up'); // só há o leve
    expect(sessionsOf(all, after.entries[0]!.key)).toHaveLength(3);
  });
});

describe('B2: a técnica do fim fica fora da conta', () => {
  const withTech = (technique: 'drop' | 'restpause', kg = 32) => {
    const w = log(BENCH, 40);
    w.entries[0]!.sets.push({ reps: 10, weight: kg, kind: 'work', technique, failure: true, rpe: 10, note: 'x', at: '2026-10-01T10:00:00Z' });
    return w;
  };
  it('3 de 3 normais sobem, com drop-set ou rest-pause; a técnica que faltou é dita à parte', () => {
    expect(next([withTech('drop')], { sets: 4, finisher: { technique: 'drop', sets: 1 } })).toMatchObject({ kind: 'up', weight: 45, reason: '+5 kg: 12 reps nas 3 séries.' });
    expect(next([withTech('restpause', 40)], { sets: 4, finisher: { technique: 'restpause', sets: 1 } }).kind).toBe('up');
    expect(next([log(BENCH, 40)], { sets: 4, finisher: { technique: 'drop', sets: 1 } }).reason).toBe('+5 kg: 12 reps nas 3 séries. Faltou o drop-set.');
    expect(next([log(BENCH, 40, undefined, 12, 2)], { sets: 4, finisher: { technique: 'drop', sets: 1 } }).reason).toMatch(/2 de 3 séries/);
  });
  it('com back-off, só a principal decide', () => {
    const w = log(BENCH, 40, undefined, 12, 1);
    w.entries[0]!.sets.push({ reps: 8, weight: 32, kind: 'work', backoff: true });
    expect(next([w], { sets: 2, backoff: { percent: 80 } }).kind).toBe('up');
  });
  it('treino só com técnica não vira base', () => {
    const only: Workout = { ...withTech('drop'), id: 'only', date: '2026-10-08' };
    only.entries = [{ ...only.entries[0]!, sets: only.entries[0]!.sets.slice(-1) }];
    expect(next([log(BENCH, 40), only], { sets: 4, finisher: { technique: 'drop', sets: 1 } })).toMatchObject({ kind: 'up', weight: 45 });
  });
  it('repetir guarda a função de cada série e zera a execução', () => {
    const w = withTech('drop');
    w.entries[0]!.perSide = true;
    w.entries[0]!.sets[1] = { ...w.entries[0]!.sets[1]!, backoff: true, rpe: 9, failure: true };
    w.entries[0]!.sets[2] = { ...w.entries[0]!.sets[2]!, failure: true, amrap: true };
    const plan = samplePlan(() => [planExercise('a', BENCH, { restSeconds: 0, sideRestSeconds: 20, perSide: true })]);
    const ex = repeatSession(sampleData({ plans: { p1: plan } }), w, new Date(2026, 9, 15), 'r')!.exercises[0]!;
    expect(ex.sets).toEqual([
      { reps: 12, weight: 40, kind: 'work', done: false },
      { reps: 12, weight: 40, kind: 'work', done: false, backoff: true },
      { reps: 12, weight: 40, kind: 'work', done: false, failure: true, amrap: true },
      { reps: 10, weight: 32, kind: 'work', done: false, technique: 'drop' }
    ]);
    expect(ex).toMatchObject({ perSide: true, restSeconds: 0, sideRestSeconds: 20 });
  });
});

describe('B3: esforço e registro antigo valem para força, ajuda e peso do corpo', () => {
  it.each([[BENCH, 40], [GRAV, 30], [PULL, 0]])('%s', (name, kg) => {
    expect(next([log(name, kg)]).kind).toBe('up'); // sem esforço anotado
    const max = next([on(log(name, kg), { rpe: 10 })]);
    expect(max).toMatchObject({ kind: 'keep', weight: kg });
    expect(max.reason).toMatch(/sem reserva \(RIR 0\)/);
    expect(next([on(log(name, kg), { failure: true })]).reason).toMatch(/até a falha/);
    // a falha pedida pelo plano não é sinal de carga pesada
    expect(next([on(log(name, kg), { failure: true, amrap: true, rpe: 10 })]).kind).toBe('up');
    const old = log(name, kg);
    old.entries[0]!.aggregated = true;
    expect(next([old])).toMatchObject({ kind: 'keep', weight: kg });
    expect(next([old]).reason).toMatch(/registro antigo/);
  });
});

describe('B4: segundos não são repetições', () => {
  const timed = (secs: number, kg: number, date = '2026-10-01'): Workout => {
    const w = log('Prancha', kg, date, secs);
    w.entries[0]!.mode = 'time';
    return w;
  };
  it('não soma volume, não gera 1RM nem recorde de volume', () => {
    const w = timed(30, 10), e = w.entries[0]!;
    expect(entryVolume(e)).toBe(0);
    expect(bestE1rm(timed(10, 10).entries[0]!)).toBeNull();
    expect(repRecords([timed(10, 10)], e.key)).toEqual([]);
    expect(recordKinds([w], timed(60, 10, '2026-10-08'), timed(60, 10, '2026-10-08').entries[0]!)).toEqual([]);
    expect(bestsBefore([timed(10, 10)], e.key, { id: 'x', date: '2026-10-08' })).toBeNull();
    // segurar cada repetição é outra coisa: a série continua por repetições
    expect(entryVolume(log(BENCH, 10).entries[0]!)).toBe(360);
  });
  it('a melhor série é a mais longa, e o resumo compara segundos', () => {
    const long = workout('2026-10-08', 'Prancha', [[45, 5], [20, 15]]);
    long.entries[0]!.mode = 'time';
    expect(bestSet(long.entries[0]!)!.reps).toBe(45);
    expect(compareWithLast([timed(30, 10)], long, long.entries[0]!)!.trend).toBe('up');
    // quando o exercício era por repetições, não há com o que comparar
    expect(compareWithLast([log('Prancha', 10)], long, long.entries[0]!)!.trend).toBe('first');
  });
  it('textos dizem segundos', () => {
    const w = timed(30, 10);
    expect(describeEntry(w.entries[0]!)).toBe('3x30s · 10kg');
    expect(setLabels(w.entries[0]!)[0]).toBe('30 s com 10 kg');
    expect(workoutAsText(w)).toContain('30s com 10 kg');
    expect(rewardToast({ kind: 'record', name: 'Prancha', reps: 30, weight: 10, records: ['weight'], e1rm: null, time: true })!.text).toBe('Recorde de carga em Prancha: 30 s com 10 kg');
  });
  it('a carga e o tempo ao abrir vêm de séries do mesmo tipo', () => {
    const d = sampleData({ workouts: [timed(40, 10), log('Prancha', 0, '2026-10-08', 10)] });
    expect(initialSets(d, 'Prancha', 'time', null, '2026-10-15').sets[0]).toMatchObject({ reps: 40, weight: 10 });
  });
});

describe('B5: volta depois de uma pausa', () => {
  const easy = on(log('Rosca', 6), { rpe: 7 });
  it('82 dias depois, mantém 6 kg, conta a pausa e oferece as escolhas', () => {
    const p = next([easy], { increment: undefined }, '2026-12-22');
    expect(p).toMatchObject({ kind: 'keep', weight: 6, pause: { days: 82, up: 7, down: 5 } });
    expect(p.reason).toBe('82 dias sem este exercício: abre com 6 kg. Confirme ou ajuste a carga.');
  });
  it('no limite de dias: um antes ainda sobe', () => {
    const at = (days: number) => next([log(BENCH, 40)], {}, new Date(Date.UTC(2026, 9, 1 + days)).toISOString().slice(0, 10));
    expect(at(RETURN_DAYS - 1)).toMatchObject({ kind: 'up', weight: 45 });
    expect(at(RETURN_DAYS)).toMatchObject({ kind: 'keep', weight: 40, pause: { up: 45, down: 35 } });
  });
  it('sem ter completado, não oferece subir; no assistido, subir é menos ajuda; no peso do corpo, só avisa', () => {
    expect(next([log(BENCH, 40, undefined, 9)], {}, '2026-12-22').pause).toEqual({ days: 82, down: 35 });
    expect(next([log(GRAV, 30)], { stack: [20, 25, 30, 35] }, '2026-12-22').pause).toEqual({ days: 82, up: 25, down: 35 });
    expect(next([log(PULL, 0)], {}, '2026-12-22')).toMatchObject({ kind: 'keep', reps: 12, pause: { days: 82 } });
  });
  it('um treino leve no meio conta como prática: não é pausa', () => {
    expect(next([easy, { ...log('Rosca', 5, '2026-12-15'), light: 'carga' }], { increment: undefined }, '2026-12-22').pause).toBeUndefined();
  });
  it('a escolha muda só as séries por fazer, com o back-off na proporção', () => {
    const plan = samplePlan(() => [planExercise('a', BENCH, { ...target, backoff: { percent: 80 } })]);
    const data = sampleData({ plans: { p1: plan }, workouts: [log(BENCH, 40, undefined, 12, 1)] });
    const ex = fromPlanExercise(data, plan.days.TER.exercises[0]!, '2026-12-22');
    expect(ex.sets.map(s => s.weight)).toEqual([40, 32.5, 32.5]);
    const s = { exercises: [ex] } as never;
    const up = answerPause(s, 0, 45).exercises[0]!;
    expect(up.sets.map(x => x.weight)).toEqual([45, 36.5, 36.5]);
    expect(up.progression!.pause).toBeUndefined();
    expect(up.progression!.reason).toBe('82 dias sem este exercício: você escolheu 45 kg.');
    expect(answerPause(s, 0, 40).exercises[0]!.sets.map(x => x.weight)).toEqual([40, 32.5, 32.5]);
    // mudou à mão antes de responder: vale a resposta
    const typed = { exercises: [{ ...ex, sets: ex.sets.map(x => (x.backoff ? x : { ...x, weight: 30 })) }] } as never;
    expect(answerPause(typed, 0, 40).exercises[0]!.sets[0]!.weight).toBe(40);
  });
});

describe('B6: redução e estagnação', () => {
  it('mostra a redução de verdade', () => {
    const p = next(['01', '05', '09'].map(d => log('Rosca', 6, `2026-10-${d}`, 7)), { increment: undefined });
    expect(p).toMatchObject({ kind: 'deload', weight: 5, reason: '−1 kg (−16,7%): 3 treinos sem evoluir com 6 kg.' });
  });
  it('quantidades diferentes de séries não provam estagnação', () => {
    expect(next([log(BENCH, 40, '2026-10-01', 7, 3), log(BENCH, 40, '2026-10-05', 7, 3), log(BENCH, 40, '2026-10-09', 7, 2)]).kind).toBe('keep');
  });
});

describe('comparável: a posição do plano e a ordem', () => {
  const week = samplePlan(day => [planExercise('a', BENCH, day === 'SEG' ? { sets: 5, reps: 5, weight: 60, increment: 5 } : { ...target, weight: 40 })]);
  const at = (w: Workout, dayKey: 'SEG' | 'TER' | 'QUI'): Workout => ({ ...w, planId: 'p1', dayKey, entries: w.entries.map(e => ({ ...e, slot: 'a' })) });
  const heavy = at(log(BENCH, 60, '2026-10-12', 5, 5), 'SEG'), volume = at(log(BENCH, 40, '2026-10-06', 9), 'TER');
  const open = (w: Workout[], day: 'SEG' | 'TER') => fromPlanExercise(sampleData({ plans: { p1: week }, workouts: w }), week.days[day].exercises[0]!, '2026-10-15').progression!;
  it('5 × 5 e 3 × 12 não se misturam', () => {
    expect(open([volume, heavy], 'TER')).toMatchObject({ weight: 40 });
    expect(open([volume, heavy], 'SEG')).toMatchObject({ weight: 60 });
  });
  it('só com a outra faixa no histórico, mantém e pede para conferir', () => {
    const p = open([heavy], 'TER');
    expect(p).toMatchObject({ kind: 'keep', weight: 60 });
    expect(p.reason).toMatch(/outra faixa de repetições.*Confira a carga/);
  });
  it('a mesma faixa em dois dias continua junta', () => {
    expect(open([volume, at(log(BENCH, 45, '2026-10-08', 9), 'QUI')], 'TER')).toMatchObject({ weight: 45 });
  });
  it('dois treinos no mesmo dia saem na ordem do início, seja qual for a do arquivo', () => {
    const a: Workout = { ...log(BENCH, 40, '2026-10-01', 9), id: 'a', startedAt: '2026-10-01T18:00:00Z' };
    const b: Workout = { ...log(BENCH, 35, '2026-10-01', 9), id: 'b', startedAt: '2026-10-01T09:00:00Z' };
    expect(next([a, b]).weight).toBe(40);
    expect(next([b, a]).weight).toBe(40);
    const noTime = [{ ...a, id: 'z', startedAt: undefined }, { ...b, id: 'y', startedAt: undefined }] as unknown as Workout[];
    expect(next(noTime).weight).toBe(next([...noTime].reverse()).weight);
  });
});

describe('o que não muda', () => {
  it('seis dias seguram, sete liberam, também na virada da semana', () => {
    expect(MIN_DAYS_BETWEEN_UPS).toBe(7);
    expect(next([log(BENCH, 40, '2026-10-04')], {}, '2026-10-10').kind).toBe('keep');
    expect(next([log(BENCH, 40, '2026-10-04')], {}, '2026-10-11').kind).toBe('up');
  });
  it('passo de 1 kg até 19,99 e de 2,5 a partir de 20; 1,25 em centésimos; falta de uma série segura', () => {
    expect(next([log(BENCH, 19.99)], { increment: undefined }).weight).toBe(20.99);
    expect(next([log(BENCH, 20)], { increment: undefined }).weight).toBe(22.5);
    expect(next([log(BENCH, 40)], { increment: 1.25 }).weight).toBe(41.25);
    expect(next([log(BENCH, 40, undefined, 12, 2)]).reason).toMatch(/2 de 3 séries/);
  });
  it('linear abre no topo e dupla na base; a trava e as fontes seguem', () => {
    expect(next([log(BENCH, 40)], { linear: true }).reps).toBe(12);
    expect(next([log(BENCH, 40)]).reps).toBe(8);
    const w = [log(BENCH, 40)];
    const from = (loadSource: 'last' | 'plan', extra = {}) => initialSets(sampleData({ workouts: w, settings: { ...sampleData().settings, loadSource } }), BENCH, 'reps', { ...target, ...extra }, '2026-12-22');
    expect(from('last')).toMatchObject({ sets: [{ weight: 40 }, {}, {}] });
    expect(from('plan')).toMatchObject({ sets: [{ weight: 30 }, {}, {}] });
    expect(from('last').progression).toBeUndefined();
    expect(initialSets(sampleData({ workouts: w }), BENCH, 'reps', { ...target, lockWeight: true }, '2026-12-22').progression).toBeUndefined();
  });
});
