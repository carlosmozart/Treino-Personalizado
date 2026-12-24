// KT05: a direção da carga (A1 a A5 da auditoria) e o que o equipamento tem.
import { describe, expect, it } from 'vitest';
import { fitLoad, loadKind, loadText, outranks } from './load';
import { parseStack, snapStack } from './stack';
import { initialSets, lightenSession, fromPlanExercise, warmupInto } from './session-start';
import { deloadSuggestion } from './deload-suggest';
import { recordKinds } from './strength';
import { repRecords } from './strength-levels';
import { bestSet, compareWithLast, describeEntry, isPersonalRecord } from './workouts';
import { compareSet, trendLabel } from './set-compare';
import { entryToPlanExercise } from './plan-edit';
import { setLabels } from './workout-card';
import { workoutFacts } from './rpg';
import { planExercise, sampleData, workout } from './testing';
import type { ActiveSession } from './session-types';
import type { PlanExercise, Workout } from './model';

const GRAV = 'Barra Fixa Assistida (Gravitron)';
const PINS = [15, 20, 25, 30, 35, 40];
const TODAY = '2026-10-15';
const target = { sets: 3, reps: 12, weight: 30, repMin: 8, repMax: 12, increment: 5 };
const log = (name: string, kg: number, date = '2026-10-01', reps = 12) => workout(date, name, Array(3).fill([reps, kg]) as [number, number][]);
const next = (w: Workout[], extra: Partial<PlanExercise> = {}) => initialSets(sampleData({ workouts: w }), w[0]!.entries[0]!.name, 'reps', { ...target, ...extra }, TODAY);
const open = (extra: Partial<PlanExercise>, name = GRAV) => fromPlanExercise(sampleData(), planExercise('a', name, { sets: 3, reps: 10, ...extra }), TODAY);
const light = (ex: ReturnType<typeof open>) => lightenSession({ exercises: [ex] } as unknown as ActiveSession, 'carga', {}).exercises[0]!;

describe('fitLoad: a intenção vira um peso que existe', () => {
  it('distingue carga externa, ajuda, lastro e peso do corpo', () => {
    expect(loadKind('Supino Reto', 40)).toBe('externa');
    expect(loadKind(GRAV, 30)).toBe('assistencia');
    expect(loadKind('Barra Fixa (Pull-up)', 10)).toBe('lastro');
    expect(loadKind('Barra Fixa (Pull-up)', 0)).toBe('corpo');
    expect(loadKind(GRAV, 0)).toBe('corpo');
    expect(loadText(GRAV, 25)).toBe('25 kg de ajuda');
    expect(loadText('Supino Reto', 42.5)).toBe('42,5 kg');
  });
  it('mais difícil sobe a carga e tira ajuda; mais leve faz o contrário; no fim, não anda', () => {
    const irregular = [5, 12, 20, 33];
    expect(fitLoad('Leg Press', 12, 14.5, 'mais', irregular)).toEqual({ weight: 20, delta: 8, limit: false });
    expect(fitLoad(GRAV, 20, 17.5, 'mais', irregular)).toEqual({ weight: 12, delta: -8, limit: false });
    expect(fitLoad('Leg Press', 20, 18, 'menos', irregular)).toMatchObject({ weight: 12 });
    expect(fitLoad(GRAV, 20, 22, 'menos', irregular)).toMatchObject({ weight: 33 });
    expect(fitLoad('Leg Press', 33, 35, 'mais', irregular)).toEqual({ weight: 33, delta: 0, limit: true });
    expect(fitLoad(GRAV, 5, 0, 'mais', irregular)).toEqual({ weight: 5, delta: 0, limit: true });
    expect(fitLoad('Leg Press', 5, 4, 'menos', irregular)).toMatchObject({ weight: 5, limit: true });
    expect(fitLoad(GRAV, 33, 36, 'menos', irregular)).toMatchObject({ weight: 33, limit: true });
    expect(fitLoad('Leg Press', 18, 18, 'igual', irregular)).toMatchObject({ weight: 20 });
    // sem pilha, a ajuda não passa de zero
    expect(fitLoad(GRAV, 2, -3, 'mais')).toEqual({ weight: 0, delta: -2, limit: false });
  });
  it('fora da pilha, os botões não andam ao contrário', () => {
    expect(snapStack(45, [30, 40], 'up')).toBe(45);
    expect(snapStack(3, [5, 10], 'down')).toBe(3);
  });
});

describe('A1: chegou ao topo com ajuda', () => {
  it.each([['com a pilha', PINS], ['sem a pilha', undefined]])('%s: 3 × 8 com 25 kg e o texto do que mudou', (_n, stack) => {
    const r = next([log(GRAV, 30)], { stack });
    expect(r.sets.map(s => [s.reps, s.weight])).toEqual([[8, 25], [8, 25], [8, 25]]);
    expect(r.progression).toMatchObject({ kind: 'up', weight: 25 });
    expect(r.progression!.reason).toMatch(/^−5 kg de ajuda/);
  });
  it('o texto diz o salto de verdade, e no último pino da ajuda oferece repetições', () => {
    expect(next([log(GRAV, 30)], { stack: [18, 30, 40] }).progression!.reason).toMatch(/^−12 kg de ajuda/);
    const r = next([log(GRAV, 15)], { stack: PINS });
    expect(r.progression).toMatchObject({ kind: 'keep', weight: 15 });
    expect(r.progression!.reason).toMatch(/último pino/);
  });
  it('sem ajuda nenhuma, passa a ser o peso do corpo e anda nas repetições', () => {
    expect(next([log(GRAV, 5)]).progression!.reason).toMatch(/^Sem ajuda/);
    expect(next([log(GRAV, 0)]).progression).toMatchObject({ kind: 'up', weight: 0, reps: 13 });
  });
});

describe('A2: dia leve', () => {
  it('no assistido, mais ajuda; sem pino acima, uma série a menos', () => {
    expect(light(open({ weight: 30, stack: PINS })).sets.map(s => s.weight)).toEqual([35, 35, 35]);
    expect(light(open({ weight: 30 })).sets[0]!.weight).toBe(35);
    expect(light(open({ weight: 40, stack: PINS })).sets.map(s => s.weight)).toEqual([40, 40]);
  });
  it('nos outros, continua 10% a menos', () => {
    expect(light(open({ weight: 40, stack: PINS }, 'Leg Press')).sets.map(s => s.weight)).toEqual([35, 35, 35]);
  });
  it('aquecimento, back-off e drop-set também ficam mais fáceis, não mais difíceis', () => {
    expect(warmupInto(open({ weight: 20, stack: PINS })).sets[0]).toMatchObject({ kind: 'warmup', weight: 30 });
    expect(warmupInto(open({ weight: 40, stack: PINS }, 'Leg Press')).sets[0]!.weight).toBe(20);
    expect(warmupInto(open({ weight: 40, stack: [10, 23, 40] }, 'Leg Press')).sets[0]!.weight).toBe(23);
    expect(open({ weight: 20, stack: PINS, backoff: { percent: 75 } }).sets.map(s => s.weight)).toEqual([20, 25, 25]);
    expect(open({ weight: 20, backoff: { percent: 75 } }).sets.map(s => s.weight)).toEqual([20, 25, 25]);
    expect(open({ weight: 25, stack: PINS, finisher: { technique: 'drop', sets: 1 } }).sets.map(s => s.weight)).toEqual([25, 25, 30]);
    expect(open({ weight: 40, stack: PINS, finisher: { technique: 'drop', sets: 2 } }, 'Leg Press').sets.map(s => s.weight)).toEqual([40, 30, 20]);
  });
});

describe('A3: menos ajuda é melhora', () => {
  const before = log(GRAV, 30), less = log(GRAV, 25, '2026-10-08'), more = log(GRAV, 35, '2026-10-08');
  it('resumo, melhor série e recordes', () => {
    expect(compareWithLast([before], less, less.entries[0]!)!.trend).toBe('up');
    expect(compareWithLast([before], more, more.entries[0]!)!.trend).toBe('down');
    expect(recordKinds([before], more, more.entries[0]!)).toEqual([]);
    expect(recordKinds([before], less, less.entries[0]!)).toEqual([]);
    expect(isPersonalRecord([before], less, less.entries[0]!)).toBe(true);
    expect(isPersonalRecord([before], more, more.entries[0]!)).toBe(false);
    expect(bestSet(workout(TODAY, GRAV, [[10, 30], [8, 20], [6, 20]]).entries[0]!)).toMatchObject({ reps: 8, weight: 20 });
    expect(outranks({ weight: 20, reps: 5 }, { weight: 30, reps: 5 }, true)).toBe(true);
  });
  it('ajuda e repetições em sentidos opostos: as repetições decidem, na série e no resumo', () => {
    const fewer = log(GRAV, 25, '2026-10-08', 7), extra = log(GRAV, 35, '2026-10-08', 14);
    expect(compareSet({ weight: 30, reps: 12 }, { weight: 25, reps: 7 }, 'reps', true)).toBe('down');
    expect(compareWithLast([before], fewer, fewer.entries[0]!)!.trend).toBe('down');
    expect(compareWithLast([before], extra, extra.entries[0]!)!.trend).toBe('up');
  });
  it('tabela por repetição, plano a partir do treino, RPG e textos', () => {
    expect(repRecords([before], before.entries[0]!.key)).toEqual([]);
    expect(entryToPlanExercise(workout(TODAY, GRAV, [[10, 30], [10, 25]]).entries[0]!, 'x').weight).toBe(25);
    expect(workoutFacts([before, less]).at(-1)!.loadUps).toBe(1);
    expect(workoutFacts([before, more]).at(-1)!.loadUps).toBe(0);
    expect(describeEntry(before.entries[0]!)).toBe('3x12 · 30kg de ajuda');
    expect(setLabels(before.entries[0]!)[0]).toBe('30 kg de ajuda × 12');
  });
});

it('A4: três semanas tirando ajuda não pedem deload; a mesma queda no supino pede', () => {
  const weeks = (a: string, b: string) => [30, 25, 20].map((kg, i) => {
    const w = log(a, kg, `2026-12-${['01', '08', '15'][i]}`, 10);
    w.entries.push(log(b, kg, w.date, 10).entries[0]!);
    return w;
  });
  const now = new Date(2026, 11, 22);
  expect(deloadSuggestion(sampleData({ workouts: weeks(GRAV, 'Paralela Assistida') }), now)).toBeNull();
  expect(deloadSuggestion(sampleData({ workouts: weeks('Supino Reto', 'Leg Press') }), now)?.reason).toBe('cargas');
});

describe('A5: no último peso do equipamento', () => {
  it('mantém, sem prometer +5 kg, e sugere repetições', () => {
    const r = next([log('Leg Press', 40)], { stack: PINS });
    expect(r.sets[0]!.weight).toBe(40);
    expect(r.progression).toMatchObject({ kind: 'keep', weight: 40 });
    expect(r.progression!.reason).toMatch(/último pino/);
    expect(r.progression!.reason).toMatch(/13 reps/);
    expect(r.progression!.reason).not.toMatch(/\+/);
  });
  it('com os halteres da pessoa, fala do halter', () => {
    const data = sampleData({ workouts: [log('Rosca Direta (Halteres)', 14)] });
    data.settings.dumbbells = [10, 12, 14];
    expect(initialSets(data, 'Rosca Direta (Halteres)', 'reps', target, TODAY).progression!.reason).toMatch(/halter mais pesado/);
  });
  it('carga que não existe na pilha: o texto diz para onde foi', () => {
    const r = next([log('Leg Press', 38, '2026-10-10', 9)], { stack: PINS });
    expect(r.sets[0]!.weight).toBe(40);
    expect(r.progression).toMatchObject({ weight: 40 });
    expect(r.progression!.reason).toMatch(/^De 38 kg para 40 kg/);
  });
  it('a redução diz os quilos e a porcentagem de verdade', () => {
    const low = ['01', '05', '09'].map(d => log('Leg Press', 40, `2026-10-${d}`, 7));
    expect(next(low, { stack: PINS }).progression).toMatchObject({ kind: 'deload', weight: 35, reason: '−5 kg (−12,5%): 3 treinos sem evoluir com 40 kg.' });
    const min = ['01', '05', '09'].map(d => log('Leg Press', 15, `2026-10-${d}`, 7));
    expect(next(min, { stack: PINS }).progression).toMatchObject({ kind: 'keep', weight: 15 });
  });
  it('carga travada não anda', () => {
    expect(open({ weight: 30, stack: PINS, lockWeight: true }).sets[0]!.weight).toBe(30);
  });
});

describe('ler a pilha digitada', () => {
  it('passo minúsculo, faixa enorme ou texto pela metade não travam nem criam pesos', () => {
    const t0 = performance.now();
    expect(parseStack('5-900/0,0000001')).toEqual([]);
    expect(parseStack(`5-${'9'.repeat(400)}/5`)).toEqual([]);
    expect(parseStack('5-100/0')).toEqual([]);
    expect(parseStack('0-10/5')).toEqual([5, 10]);
    expect(parseStack('5-')).toEqual([]);
    expect(parseStack('5-100/')).toEqual([]);
    expect(parseStack('2,5; 5,')).toEqual([2.5, 5]);
    expect(parseStack('5-100/5 '.repeat(5000)).length).toBe(20);
    expect(performance.now() - t0).toBeLessThan(200);
  });
});

it('o que o app fala da ajuda: aviso da próxima série e seta', () => {
  expect(trendLabel('up', { weight: 30, reps: 12 }, 'reps', true)).toBe('Melhor que da última vez (30 kg de ajuda × 12)');
  expect(trendLabel('down', { weight: 25, reps: 12 }, 'reps', true)).toBe('Abaixo da última vez (25 kg de ajuda × 12)');
});
