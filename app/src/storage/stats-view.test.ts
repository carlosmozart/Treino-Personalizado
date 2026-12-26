// KT17: as Estatísticas da tela em Kotlin dizem o mesmo que as da página. O Kotlin grava estes registros no Room, lê
// de volta e compara com `views` (StatsReaderTest). Mudou de propósito? `npx vitest run src/storage/stats-view -u`.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { groupsOf } from '../domain/query-compare';
import { normalizeExerciseName } from '../domain/text';
import { statsLines, statsView } from '../domain/stats-view';
import type { AppData, Workout } from '../domain/model';
import { splitData } from './records';
import { richData } from './testing-data';

// as horas dos textos são locais: o mesmo fuso em qualquer computador
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const zone = env.TZ;
beforeAll(() => { env.TZ = 'America/Sao_Paulo'; });
afterAll(() => { if (zone === undefined) delete env.TZ; else env.TZ = zone; });

const lift = (name: string, sets: number, weight: number) => ({ key: normalizeExerciseName(name), name, mode: 'reps' as const, sets: Array.from({ length: sets }, () => ({ reps: 8, weight, kind: 'work' as const })) });
const workout = (id: string, at: string, entries: Workout['entries']): Workout => ({ id, date: at.slice(0, 10), source: 'app', startedAt: at, endedAt: at, dayName: 'Treino', planId: 'p1', dayKey: 'SEG', entries });

function data(): AppData {
  const d = richData();
  d.workouts.push(
    workout('w-puxar', '2026-10-06T12:00:00.000Z', [lift('Remada Curvada (Barra)', 22, 30), lift('Barra Fixa (Pull-up)', 3, 10)]),
    workout('w-pernas', '2026-10-13T20:30:00.000Z', [lift('Agachamento Livre', 12, 100), lift('Levantamento Terra', 4, 150)]),
    workout('w-hoje', '2026-10-15T10:00:00.000Z', [lift('Supino Reto (Barra)', 12, 60), lift('Rosca Direta (Barra)', 5, 15)])
  );
  for (const w of ['2026-10-13', '2026-10-15']) d.checkins[w] = { dayKey: 'SEG' };
  d.profile.weightKg = 80;
  // o primeiro treino com o peso do corpo vem antes da primeira pesagem
  d.profile.weighIns = [{ date: '2026-10-06', weight: 80.15 }, { date: '2026-10-12', weight: 79.9 }];
  d.settings = { ...d.settings, volumeBodyweight: true, weekStart: 'dom', weeklySetTargets: { Costas: { min: 4, max: 6 } } };
  return d;
}

test('o exemplo que o Kotlin lê', async () => {
  const d = data(), times = ['2026-10-10T15:00:00.000Z', '2026-10-15T15:00:00.000Z', '2027-06-01T12:00:00.000Z'].map(t => new Date(t));
  const views = times.map(now => ({ now: now.getTime(), ...statsView(d, now) }));
  const [, today, later] = views;
  expect(today!.blocks[1]).toEqual({ label: 'Este mês', value: '4', hint: 'dias treinados' });
  expect(today!.blocks[3]).toEqual({ label: 'Peso em 30 dias', value: '-0,2 kg', hint: '' });
  expect(today!.volume.change).toMatch(/^[+-]\d+%$/);
  expect(today!.volume.foot).toContain('Semanas de domingo a sábado');
  expect(today!.volume.foot).toContain('primeira pesagem (06/10/2026)');
  expect(views[0]!.series.rows.find(r => r.group === 'Costas')).toMatchObject({ min: 4, max: 6, status: 'acima' });
  expect(new Set(today!.series.rows.map(r => r.status)).size).toBeGreaterThan(1);
  expect(new Set(today!.recovery.rows.map(r => r.status)).size).toBe(3);
  expect(today!.recovery.rows.map(r => r.note).join()).toMatch(/amanhã às \d+h|sábado às \d+h/);
  expect(today!.balance.length).toBeGreaterThan(1);
  expect(later!.recovery.intro).toContain('já descansaram');
  expect(later!.volume.change).toBe('');
  expect(statsLines(d, times[1]!).join()).not.toContain('Sequência');
  const recordsOf = (x: AppData) => [...splitData(x)].flatMap(([c, list]) => list.map(([id, v]) => ({ c, id, v })));
  // sem pesagens, com o plano ativo já apagado e o recorde gravado menor que a sequência de hoje
  const unweighed = data();
  unweighed.profile.weighIns = [];
  unweighed.activePlanId = 'apagado';
  unweighed.gamification.longestStreak = 0;
  // pesou no mesmo dia do primeiro treino com o peso do corpo: o aviso da primeira pesagem não cabe
  const sameDay = data();
  sameDay.profile.weighIns = [{ date: '2026-10-05', weight: 80 }];
  const others = [unweighed, sameDay].map(x => ({ groups: groupsOf(x), records: recordsOf(x), views: [{ now: times[1]!.getTime(), ...statsView(x, times[1]!) }] }));
  expect(others[0]!.views[0]!.volume.foot).toContain('usa o peso do Perfil');
  expect(others[0]!.views[0]!.blocks[2]).toEqual({ label: 'Sequência', value: '1', hint: 'recorde 1' });
  expect(others[1]!.views[0]!.volume.foot).not.toContain('primeira pesagem');
  await expect(`${JSON.stringify({ timeZone: env.TZ, groups: groupsOf(d), records: recordsOf(d), views, others }, null, 1)}\n`).toMatchFileSnapshot('fixtures/stats-view.json');
});
