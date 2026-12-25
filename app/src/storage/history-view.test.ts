// KT17: o Histórico da tela em Kotlin diz o mesmo que o da página. O Kotlin grava estes registros no Room, lê de
// volta e compara com `view` (HistoryReaderTest). Mudou de propósito? `npx vitest run src/storage/history-view -u`.
import { expect, test } from 'vitest';
import { calendarLines, calendarMonth, historyLines, historyView } from '../domain/history-view';
import type { AppData, Workout } from '../domain/model';
import { volumeOptions } from '../domain/workouts';
import { splitData } from './records';
import { richData } from './testing-data';

const strength = (id: string, date: string, sets: [number, number][], over: Partial<Workout> = {}): Workout => ({
  id, date, source: 'app', ...over,
  entries: [{ key: 'supino reto', name: 'Supino Reto', mode: 'reps', sets: sets.map(([reps, weight], i) => ({ reps, weight, kind: 'work', at: `${date}T10:${String(i * 7).padStart(2, '0')}:10.000Z` })) }]
});

function data(): AppData {
  const d = richData();
  d.workouts.push(
    strength('w-leve', '2026-10-12', [[8, 50], [6, 50], [10, 40]], { startedAt: '2026-10-12T10:00:00.000Z', durationMin: 45, dayName: 'Segunda-feira: Peito', light: 'series' }),
    strength('w-recorde', '2026-11-03', [[8, 1000.25], [7, 50], [9, 40]], { startedAt: '2026-11-03T10:00:00.000Z', dayName: 'Terça · A', heart: { avg: 118, max: 151, min: 80, n: 30, origin: 'com.mi.health', watchMin: 52 } }),
    { id: 'w-lastro', date: '2026-11-03', source: 'app', startedAt: '2026-11-03T18:00:00.000Z', dayName: 'Quarta', entries: [
      { key: 'barra fixa', name: 'Barra Fixa', mode: 'reps', sets: [{ reps: 5, weight: 10, kind: 'work' }] },
      { key: 'prancha', name: 'Prancha', mode: 'time', sets: [{ reps: 60, weight: 0, kind: 'work', note: 'firme' }] },
      { key: 'eliptico', name: 'Elíptico', mode: 'cardio', sets: [], cardio: { minutes: 12.5, level: 7 } }
    ] }
  );
  d.activities = {
    ...d.activities, a2: { id: 'a2', date: '2026-12-01', kind: 'outra', minutes: 60, note: 'Escalada' }, a3: { id: 'a3', date: '2026-10-07', kind: 'sauna', minutes: 75, note: 'depois' },
    a4: { id: 'a4', date: '2026-10-20', kind: 'outra', minutes: 5 }
  };
  d.settings = { ...d.settings, volumeWarmup: true, volumeBodyweight: true, weekStart: 'dom' };
  return d;
}

test('o exemplo que o Kotlin lê', async () => {
  const d = data(), view = historyView(d);
  expect(view.map(m => m.heading)).toEqual(['Dezembro de 2026 · 0 treinos · 1 atividade', 'Novembro de 2026 · 2 treinos', 'Outubro de 2026 · 4 treinos · 3 atividades', 'Setembro de 2026 · 1 treino']);
  const [bar, record] = view[1]!.workouts;
  // o corpo (79,9 kg) entra na barra fixa; o nome sem o dia da semana
  expect(bar).toMatchObject({ title: 'Quarta', meta: '3 exercícios · 449,5 kg' });
  expect(bar!.entries.map(e => e.text)).toEqual(['1x5 · 10kg', '1x60s · 0kg', '12,5min · nível 7']);
  expect(bar!.entries[1]).toMatchObject({ sets: [{ text: '0×60s', trend: 'up', record: '' }], notes: ['Série 1: firme'] });
  expect(record).toMatchObject({ title: 'A', meta: '1 exercício · 118 bpm de média · 8.712 kg', heart: 'Relógio: 118 bpm de média · 151 máx. · 52 min no relógio (mín. 80, 30 medidas, de Mi Fitness)' });
  expect(record!.entries[0]!.text).toBe('8/7/9 · 1000,25-40kg · 15 min');
  // contra o último treino normal, e não contra o dia leve
  expect(record!.entries[0]!.sets).toEqual([
    { text: '1.000,25×8', warmup: false, trend: 'up', record: 'maior carga, melhor 1RM estimado' }, { text: '50×7', warmup: false, trend: 'up', record: '' }, { text: '40×9', warmup: false, trend: null, record: '' }
  ]);
  expect(view[2]!.activities).toEqual([{ title: 'Outra · 5 min', when: '20 out' }, { title: 'Corrida · 30 min', when: '7 out' }, { title: 'Sauna · 1 h 15', when: '7 out · depois' }]);
  expect(historyLines(d).join()).not.toContain('pegada');

  // o calendário de cada mês, com hoje no meio do último
  const today = '2026-12-10', days = { workouts: d.workouts, activities: Object.values(d.activities ?? {}) };
  const calendar = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map(month => {
    const c = calendarMonth(days, month, 'dom', today, volumeOptions(d));
    return { month, ...c, weeks: c.weeks.map(w => w.map(x => x && { ...x, workouts: x.workouts.map(o => o.id), activities: x.activities.map(o => o.id) })) };
  });
  const day = (m: number, n: number) => calendar[m]!.weeks.flat().find(x => x?.day === n)!;
  expect(calendar.map(c => [c.back, c.forward])).toEqual([[false, true], [false, true], [true, true], [true, true], [true, false]]);
  expect(calendar[3]).toMatchObject({ title: 'Novembro de 2026', summary: '2 treinos · 9,2 t', letters: ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] });
  expect(day(3, 3)).toMatchObject({ title: '2 treinos', metric: '9,2 t', activity: '', label: '3 de novembro, 2 treinos, 9,2 t', future: false });
  expect(day(2, 7).label).toContain('Corrida, Sauna');
  expect(day(4, 1)).toMatchObject({ title: '', metric: '', activity: 'Escalada', label: '1 de dezembro, Escalada' });
  expect(day(4, 10)).toMatchObject({ today: true, future: false, label: '10 de dezembro, sem treino' });
  expect(day(4, 11)).toMatchObject({ today: false, future: true });
  expect(calendarLines(d, today)[0]).toBe('Novembro de 2026 | 2 treinos · 9,2 t | DSTQQSS | <> | 0.2 3 de novembro, 2 treinos, 9,2 t');

  const records = [...splitData(d)].flatMap(([c, list]) => list.map(([id, v]) => ({ c, id, v })));
  await expect(`${JSON.stringify({ records, view, today, calendar }, null, 1)}\n`).toMatchFileSnapshot('fixtures/history-view.json');
});
