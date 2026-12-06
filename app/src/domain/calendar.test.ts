// Y22: calendário do mês no histórico.
import { describe, expect, it } from 'vitest';
import { monthGrid, shiftMonth } from './calendar';
import type { Activity, Workout } from './model';

const w = (id: string, date: string): Workout => ({ id, date, source: 'app', entries: [] });

describe('Y22: calendário do mês', () => {
  it('troca de mês passando pelo ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-05', -14)).toBe('2025-03');
  });

  it('semanas completas a partir do dia escolhido; os treinos e atividades só no mês', () => {
    const data = { workouts: [w('a', '2026-12-01'), w('b', '2026-12-01'), w('c', '2026-12-15'), w('fora', '2026-11-30')], activities: [{ id: 'x', date: '2026-12-02', kind: 'corrida', minutes: 30 } as Activity] };
    const seg = monthGrid('2026-12', data, 'seg', '2026-12-06');
    // 1/12/2026 é terça: a grade começa na segunda 30/11 e termina no domingo 03/01
    expect(seg[0]![0]).toMatchObject({ date: '2026-11-30', inMonth: false, workouts: [] });
    expect(seg[0]![1]!.workouts.map(x => x.id)).toEqual(['a', 'b']);
    expect(seg[0]![2]!.activities).toHaveLength(1);
    expect(seg.at(-1)!.at(-1)!.date).toBe('2027-01-03');
    expect(seg.flat().find(c => c.date === '2026-12-07')!.future).toBe(true);
    expect(monthGrid('2026-12', data, 'dom', '2026-12-06')[0]![0]!.date).toBe('2026-11-29');
    expect(monthGrid('2026-12', data, 'sab', '2026-12-06')[0]![0]!.date).toBe('2026-11-28');
    // fevereiro de 2027 começa numa segunda: quatro semanas
    expect(monthGrid('2027-02', data, 'seg', '2026-12-06')).toHaveLength(4);
  });
});
