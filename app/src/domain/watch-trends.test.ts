import { describe, expect, it } from 'vitest';
import type { Workout } from './model';
import { sleepByDay, sleepVsWorkout, summarize, trendDays } from './watch-trends';

const night = (date: string, hours: number) => {
  const end = new Date(`${date}T07:00:00`).getTime();
  return { start: end - hours * 3600_000, end, stages: [] as [number, number, number][] };
};
const w = (id: string, date: string, dayName: string, kg: number): Workout => ({
  id, date, dayName, source: 'app', durationMin: 60,
  entries: [{ name: 'Supino reto', sets: [{ reps: 10, weight: kg, kind: 'work' }] }]
} as unknown as Workout);

describe('sono e passos no Progresso', () => {
  it('os 28 dias até hoje, e o sono de cada noite (a que termina no dia)', () => {
    const days = trendDays('2026-12-18');
    expect(days).toHaveLength(28);
    expect([days[0], days.at(-1)]).toEqual(['2026-11-21', '2026-12-18']);
    const sleep = sleepByDay([night('2026-12-17', 6.75), night('2026-12-18', 7)], days);
    expect([sleep.get('2026-12-17'), sleep.get('2026-12-18'), sleep.get('2026-12-16')]).toEqual([405, 420, null]);
  });

  it('média, dias com dado e o melhor, sem os dias vazios', () => {
    expect(summarize([8000, null, 0, 10000])).toEqual({ avg: 9000, count: 2, best: 10000 });
    expect(summarize([null, null])).toEqual({ avg: null, count: 0, best: null });
  });

  it('o treino depois de noite curta x boa, comparado ao normal do mesmo treino', () => {
    // Push: 1000 kg normal; 900 depois de 5 h (−10%), 1100 depois de 8 h (+10%); Pull é outro treino
    const ws = [
      w('a', '2026-12-01', 'Segunda: Push', 1000), w('b', '2026-12-04', 'Quinta: Push', 900),
      w('c', '2026-12-08', 'Push', 1100), w('d', '2026-12-11', 'Push', 1000), w('e', '2026-12-15', 'Push', 850),
      w('f', '2026-12-02', 'Pull', 500)
    ];
    const sleep = new Map<string, number | null>([
      ['2026-12-04', 300], ['2026-12-15', 330], ['2026-12-08', 480], ['2026-12-11', 450], ['2026-12-02', 300]
    ]);
    const r = sleepVsWorkout(ws, sleep, '2026-12-18');
    expect(r.n).toBe(4); // o Pull não tem com o que comparar
    const by = Object.fromEntries(r.bands.map(b => [b.id, [b.n, b.change]]));
    expect(by.curta![0]).toBe(2);
    expect(by.curta![1]).toBeLessThan(-10);
    expect(by.boa![0]).toBe(2);
    expect(by.boa![1]).toBeGreaterThan(5);
    expect(by.media).toEqual([0, null]);
  });
});
