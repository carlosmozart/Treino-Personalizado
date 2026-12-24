// Relógio pelo Health Connect: batimentos do treino, noite de sono e o treino gravado (M50).
import { describe, expect, it } from 'vitest';
import {
  heartFromTotals, heartSummary, heartTargets, heartText, hcWorkout, watchActivities, watchSessionFor, hcWritePlan, nightOf, setHeartOff, setWorkoutHeart, sleepScore, workoutsNeedingHeart, workoutWindow, durationText
} from './watch';
import type { Workout } from './model';
import { sampleData } from './testing';

const at = (s: string) => new Date(s).getTime();
const w = (over: Record<string, unknown> = {}): Workout => ({
  id: 'w1', date: '2026-12-14', source: 'app', dayName: 'A: Peito', startedAt: '2026-12-14T18:00:00', endedAt: '2026-12-14T19:00:00', durationMin: 60,
  entries: [
    { key: 'supino', name: 'Supino Reto', mode: 'reps', sets: [{ kind: 'work', weight: 60, reps: 10 }, { kind: 'work', weight: 62.5, reps: 8 }, { kind: 'warmup', weight: 30, reps: 10 }] },
    { key: 'esteira', name: 'Esteira', mode: 'cardio', sets: [], cardio: { minutes: 15, km: 2.5 } }
  ],
  ...over
} as Workout);

describe('batimentos do treino', () => {
  it('o intervalo vem do começo e do fim (ou da duração); sem começo, nada', () => {
    expect(workoutWindow(w())).toEqual({ start: at('2026-12-14T18:00:00'), end: at('2026-12-14T19:00:00') });
    expect(workoutWindow(w({ endedAt: undefined, durationMin: 30 }))!.end).toBe(at('2026-12-14T18:30:00'));
    expect(workoutWindow(w({ startedAt: undefined }))).toBeNull();
    expect(workoutWindow(w({ endedAt: '2026-12-15T03:00:00' }))).toBeNull(); // esquecido aberto
  });

  it('média, máxima e mínima só dentro do treino; com menos de 3 medidas, nada', () => {
    const s = at('2026-12-14T18:00:00');
    const samples: [number, number][] = [[s - 60_000, 70], [s + 60_000, 100], [s + 120_000, 140], [s + 180_000, 161], [s + 7200_000, 80]];
    expect(heartSummary(samples, s, s + 3600_000)).toEqual({ avg: 134, max: 161, min: 100, n: 3 });
    expect(heartSummary(samples.slice(0, 3), s, s + 3600_000)).toBeNull();
  });

  it('pelos totais do Health Connect, quando a leitura um a um vem vazia', () => {
    expect(heartFromTotals({ count: 40, avg: 121.6, max: 158, min: 88 })).toEqual({ avg: 122, max: 158, min: 88, n: 40 });
    expect(heartFromTotals({ count: 2, avg: 100, max: 110, min: 90 })).toBeNull();
    expect(heartFromTotals({ count: 0, avg: null, max: null, min: null })).toBeNull();
  });

  it('procura os treinos recentes sem batimentos e guarda', () => {
    const now = new Date('2026-12-15T10:00:00');
    const list = [w(), w({ id: 'velho', date: '2026-12-01', startedAt: '2026-12-01T18:00:00', endedAt: '2026-12-01T19:00:00' }), w({ id: 'com', heart: { avg: 1, max: 1, min: 1, n: 3 } })];
    expect(workoutsNeedingHeart(list, now).map(x => x.id)).toEqual(['w1']);
    const data = sampleData({ workouts: [w()] });
    const r = setWorkoutHeart(data, 'w1', { avg: 120, max: 150, min: 90, n: 30 }, now);
    expect(r.data.workouts[0]!.heart).toEqual({ avg: 120, max: 150, min: 90, n: 30 });
    expect(r.data.sync.changed['workout:w1']).toBeDefined();
  });
});

describe('sessão de musculação do relógio', () => {
  const s = (start: string, end: string, over: Record<string, unknown> = {}) => ({ start: at(start), end: at(end), type: 70, origin: 'com.mi.health', ...over });
  // anotado no app em 3 min, no fim; o relógio gravou os 30 min de verdade
  const short = w({ startedAt: '2026-12-17T20:24:00', endedAt: '2026-12-17T20:27:00', durationMin: 3, date: '2026-12-17' });
  const now = new Date('2026-12-17T21:00:00');

  it('acha a sessão que cruza o treino ou fica perto dele (até 2 h), só musculação e não deste app', () => {
    const win = { start: at('2026-12-17T20:24:00'), end: at('2026-12-17T20:27:00') };
    const real = s('2026-12-17T19:50:00', '2026-12-17T20:20:00');
    expect(watchSessionFor(win, [real])).toBe(real);
    expect(watchSessionFor(win, [s('2026-12-17T19:50:00', '2026-12-17T20:20:00', { type: 56 })])).toBeNull(); // corrida
    expect(watchSessionFor(win, [s('2026-12-17T19:50:00', '2026-12-17T20:20:00', { origin: 'com.treinopersonalizado.app.novo' })])).toBeNull();
    expect(watchSessionFor(win, [s('2026-12-17T15:00:00', '2026-12-17T16:00:00')])).toBeNull(); // longe demais
    // a que cruza ganha da que só está perto
    const overlap = s('2026-12-17T20:00:00', '2026-12-17T20:30:00');
    expect(watchSessionFor(win, [real, overlap])).toBe(overlap);
  });

  it('os batimentos vêm do horário do relógio; sem sessão, do app; cada sessão serve a um treino', () => {
    const real = s('2026-12-17T19:50:00', '2026-12-17T20:20:00');
    expect(heartTargets([short], [real], now)).toEqual([{ id: 'w1', start: real.start, end: real.end, watchMin: 30 }]);
    expect(heartTargets([short], [], now)).toEqual([{ id: 'w1', start: at('2026-12-17T20:24:00'), end: at('2026-12-17T20:27:00') }]);
    // já com batimentos só do app: refaz quando a sessão aparece; com os do relógio, deixa
    const done = { ...short, heart: { avg: 90, max: 100, min: 80, n: 6 } };
    expect(heartTargets([done], [], now)).toEqual([]);
    expect(heartTargets([done], [real], now)).toHaveLength(1);
    expect(heartTargets([{ ...done, heart: { ...done.heart, watchMin: 30 } }], [real], now)).toEqual([]);
    // dois treinos no dia, uma sessão: só o primeiro usa
    const second = { ...short, id: 'w2', startedAt: '2026-12-17T20:40:00', endedAt: '2026-12-17T20:45:00' };
    const got = heartTargets([short, second], [real], now);
    expect(got.map(g => [g.id, g.watchMin ?? null])).toEqual([['w1', 30], ['w2', null]]);
    // o primeiro já tem os do relógio: o segundo não pega a sessão dele
    expect(heartTargets([{ ...short, heart: { avg: 90, max: 100, min: 80, n: 6, watchMin: 30 } }, second], [real], now).map(g => [g.id, g.watchMin ?? null])).toEqual([['w2', null]]);
    expect(heartText({ avg: 112, max: 151, min: 70, n: 60, watchMin: 30 })).toBe('112 bpm de média · 151 máx. · 30 min no relógio');
  });
});

describe('KT10: associação com o relógio', () => {
  const now = new Date('2026-12-14T23:00:00');
  const s = (start: string, end: string, origin = 'com.mi.health') => ({ start: at(start), end: at(end), type: 70, origin });

  it('duas sessões próximas: cada treino fica com a que mais cruza com ele', () => {
    const morning = w({ id: 'cedo', startedAt: '2026-12-14T17:00:00', endedAt: '2026-12-14T17:40:00' });
    const a = s('2026-12-14T17:02:00', '2026-12-14T17:41:00'), b = s('2026-12-14T18:01:00', '2026-12-14T19:02:00');
    expect(heartTargets([w(), morning], [b, a], now).map(t => [t.id, t.start])).toEqual([['cedo', a.start], ['w1', b.start]]);
  });

  it('a mesma sessão gravada por dois apps, ou por este app, não vira batimento de outro treino', () => {
    const twice = [s('2026-12-14T18:01:00', '2026-12-14T19:00:00'), s('2026-12-14T18:01:00', '2026-12-14T19:00:00', 'com.google.android.apps.fitness')];
    expect(heartTargets([w()], twice, now)).toHaveLength(1);
    const own = s('2026-12-14T18:00:00', '2026-12-14T19:00:00', 'com.treinopersonalizado.app');
    expect(heartTargets([w()], [own], now)[0]).not.toHaveProperty('watchMin');
  });

  it('horários com fuso valem pelo instante, não pelo texto', () => {
    const utc = w({ startedAt: '2026-12-14T15:00:00Z', endedAt: '2026-12-14T16:00:00Z' });
    const watch = s('2026-12-14T12:00:00-03:00', '2026-12-14T13:00:00-03:00');
    expect(heartTargets([utc], [watch], new Date('2026-12-14T18:00:00Z'))[0]).toMatchObject({ start: watch.start, watchMin: 60 });
  });

  it('sincronização tardia vale até 7 dias; depois o treino fica como está', () => {
    const late = s('2026-12-14T18:01:00', '2026-12-14T19:00:00');
    expect(heartTargets([w()], [late], new Date('2026-12-20T20:00:00'))).toHaveLength(1);
    expect(heartTargets([w()], [late], new Date('2026-12-22T20:00:00'))).toEqual([]);
  });

  it('desvinculado: os batimentos saem, não voltam sozinhos, e a sessão fica livre para outro treino', () => {
    const data = { ...sampleData(), workouts: [w({ heart: { avg: 120, max: 150, min: 80, n: 20, watchMin: 59, origin: 'com.mi.health' } })] };
    const off = setHeartOff(data, 'w1', true, now).data;
    expect(off.workouts[0]).toMatchObject({ heartOff: true });
    expect(off.workouts[0]).not.toHaveProperty('heart');
    expect(off.sync.changed).toHaveProperty('workout:w1');
    const session = s('2026-12-14T18:01:00', '2026-12-14T19:00:00');
    expect(heartTargets(off.workouts, [session], now)).toEqual([]);
    expect(workoutsNeedingHeart(off.workouts, now)).toEqual([]);
    const other = w({ id: 'w2', startedAt: '2026-12-14T19:05:00', endedAt: '2026-12-14T19:10:00' });
    expect(heartTargets([...off.workouts, other], [session], now)).toMatchObject([{ id: 'w2', watchMin: 59 }]);
    expect(heartTargets(setHeartOff(off, 'w1', false, now).data.workouts, [session], now)).toHaveLength(1);
  });
});

describe('atividades do relógio (Y51)', () => {
  const now = new Date('2026-12-17T21:00:00');
  const s = (start: string, min: number, type: number, over: Record<string, unknown> = {}) =>
    ({ start: at(start), end: at(start) + min * 60_000, type, origin: 'com.mi.health', title: null, ...over });
  const none = { sync: { changed: {}, deleted: {} } };

  it('corrida, caminhada e bicicleta viram atividade; musculação, deste app, curta ou antiga, não', () => {
    const got = watchActivities([
      s('2026-12-17T18:10:00', 17, 56), s('2026-12-16T07:00:00', 40, 79), s('2026-12-15T19:00:00', 25, 8),
      s('2026-12-17T19:50:00', 30, 70), s('2026-12-17T07:00:00', 30, 56, { origin: 'com.treinopersonalizado.app.novo' }),
      s('2026-12-17T08:00:00', 3, 56), s('2026-12-09T08:00:00', 30, 56)
    ], none, new Set(), now);
    expect(got.map(a => [a.kind, a.minutes, a.date])).toEqual([['corrida', 17, '2026-12-17'], ['caminhada', 40, '2026-12-16'], ['bicicleta', 25, '2026-12-15']]);
    expect(got[0]!.id).toBe(`relogio-${at('2026-12-17T18:10:00')}-56`);
  });

  it('tipo sem par vira "Outra" com nome; já registrada, apagada, dispensada ou anotada à mão some', () => {
    expect(watchActivities([s('2026-12-17T10:00:00', 30, 48)], none, new Set(), now)[0]).toMatchObject({ kind: 'outra', note: 'Pilates' });
    expect(watchActivities([s('2026-12-17T10:00:00', 30, 999, { title: 'Corrida intervalada (básica)' })], none, new Set(), now)[0]).toMatchObject({ kind: 'outra', note: 'Corrida intervalada (básica)' });
    const run = s('2026-12-17T18:10:00', 17, 56);
    const id = `relogio-${run.start}-56`;
    expect(watchActivities([run], { ...none, activities: { [id]: { id, date: '2026-12-17', kind: 'corrida', minutes: 17 } } }, new Set(), now)).toEqual([]);
    expect(watchActivities([run], { sync: { changed: {}, deleted: { [`activity:${id}`]: 'x' } } }, new Set(), now)).toEqual([]);
    expect(watchActivities([run], none, new Set([id]), now)).toEqual([]);
    expect(watchActivities([run], { ...none, activities: { a: { id: 'a', date: '2026-12-17', kind: 'corrida', minutes: 20 } } }, new Set(), now)).toEqual([]);
    expect(watchActivities([run], { ...none, activities: { a: { id: 'a', date: '2026-12-16', kind: 'corrida', minutes: 20 } } }, new Set(), now)).toHaveLength(1);
  });
});

describe('sono', () => {
  it('a noite que acabou hoje, sem os acordados, com as fases', () => {
    const start = at('2026-12-14T23:30:00');
    const end = at('2026-12-15T07:00:00');
    const night = nightOf([
      { start: at('2026-12-15T14:00:00'), end: at('2026-12-15T14:30:00'), stages: [] }, // cochilo
      { start, end, stages: [[start, start + 90 * 60_000, 4], [start + 90 * 60_000, start + 180 * 60_000, 5], [start + 180 * 60_000, start + 200 * 60_000, 1], [start + 200 * 60_000, end, 6]] }
    ], '2026-12-15')!;
    expect(night).toMatchObject({ asleepMin: 430, deepMin: 90, lightMin: 90, remMin: 250 });
    expect(durationText(night.asleepMin)).toBe('7 h 10 min');
    expect(nightOf([], '2026-12-15')).toBeNull();
    expect(nightOf([{ start, end, stages: [] }], '2026-12-17')).toBeNull();
  });

  it('a sugestão do check-in pelas horas dormidas', () => {
    expect([4 * 60, 5.5 * 60, 6.5 * 60, 7.5 * 60, 9 * 60].map(sleepScore)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('gravar o treino (M50)', () => {
  it('o treino vira sessão com o nome do dia e o que foi feito', () => {
    expect(hcWorkout(w())).toEqual({
      id: 'w1', start: new Date('2026-12-14T18:00:00').toISOString(), end: new Date('2026-12-14T19:00:00').toISOString(),
      title: 'A: Peito', notes: 'Supino Reto: 2 × 8 · 62,5 kg\nEsteira: 15 min · 2,5 km'
    });
    expect(hcWorkout(w({ startedAt: undefined }))).toBeNull();
  });

  it('grava o novo e o editado, apaga o que sumiu e deixa o resto', () => {
    const now = new Date('2026-12-15T10:00:00');
    const first = hcWritePlan([w()], {}, now);
    expect(first.write.map(x => x.id)).toEqual(['w1']);
    expect(hcWritePlan([w()], first.keep, now).write).toEqual([]);
    const edited = hcWritePlan([w({ dayName: 'A: Peito e ombro' })], first.keep, now);
    expect(edited.write.map(x => x.title)).toEqual(['A: Peito e ombro']);
    const gone = hcWritePlan([], first.keep, now);
    expect(gone).toMatchObject({ write: [], remove: ['w1'], keep: {} });
    // importados e antigos não são gravados
    expect(hcWritePlan([w({ source: 'import' }), w({ id: 'v', date: '2026-10-01' })], {}, now).write).toEqual([]);
  });
});
