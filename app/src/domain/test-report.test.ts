import { describe, expect, it } from 'vitest';
import type { AppData, Workout } from './model';
import { dataChecks, percentiles, testReport, type ReportInput } from './test-report';
import { planExercise, sampleData, samplePlan, workout } from './testing';

const NOW = new Date(2026, 11, 23, 20);
const plan = samplePlan(() => [planExercise('e1', 'Supino Reto', { repMin: 8, repMax: 12, weight: 40 })]);
const done = (date: string, reps: number, weight: number, id: string): Workout => {
  const w = workout(date, 'Supino Reto', [[reps, weight], [reps, weight], [reps, weight]], id);
  return { ...w, planId: 'p1', dayKey: 'SEG', dayName: 'Treino SEG', startedAt: new Date(`${date}T18:00:00`).toISOString(), entries: [{ ...w.entries[0]!, slot: 'e1', note: 'SEGREDO nota' }] };
};
const data = (extra: Partial<AppData> = {}): AppData => {
  const d = sampleData({ plans: { p1: plan }, workouts: [done('2026-12-07', 12, 40, 'a'), done('2026-12-14', 8, 42.5, 'b')], ...extra });
  d.profile.name = 'SEGREDO nome';
  return d;
};
const input = (d: AppData, extra: Partial<ReportInput> = {}): ReportInput =>
  ({ data: d, now: NOW, device: ['Versão 9'], checks: [], timings: [], events: [], errors: [], withTraining: true, ...extra });

describe('relatório do app', () => {
  it('põe a sugestão daquele dia ao lado do que foi feito, sem olhar o que veio depois', () => {
    const text = testReport(input(data()));
    const second = text.slice(text.indexOf('2026-12-14 18:00'), text.indexOf('2026-12-07 18:00'));
    expect(second).toContain('feito:    42,5×8 · 42,5×8 · 42,5×8');
    expect(second).toMatch(/sugerido: 42,5×8 .*\[up\]/);
    const first = text.slice(text.indexOf('2026-12-07 18:00'), text.indexOf('== O que o app vai sugerir'));
    expect(first).not.toContain('42,5');
  });
  it('não leva nome, notas nem peso; sem os treinos, também não leva cargas', () => {
    const d = data({ dayNotes: { '2026-12-10': { reason: 'doente', note: 'SEGREDO' } as never } });
    d.profile.weighIns = [{ date: '2026-12-01', weight: 87.3 }];
    const all = testReport(input(d));
    expect(all).not.toMatch(/SEGREDO|87,3|doente/);
    const short = testReport(input(d, { withTraining: false }));
    expect(short).not.toMatch(/Supino|42,5|SEGREDO/);
    expect(short).toContain('2 treinos, 6 séries de trabalho');
  });
  it('a conferência acusa treino repetido, no futuro e fora de ordem', () => {
    expect(dataChecks(data(), NOW).filter(c => !c.ok)).toEqual([]);
    const bad = dataChecks(data({ workouts: [done('2026-12-30', 8, 40, 'a'), done('2026-12-07', 8, 40, 'a')] }), NOW).filter(c => !c.ok).map(c => c.text).join('|');
    expect(bad).toMatch(/mesmo id/);
    expect(bad).toMatch(/no futuro/);
    expect(bad).toMatch(/fora da ordem/);
  });
  it('funciona sem treino e sem plano', () => {
    expect(testReport(input(sampleData({ plans: {}, activePlanId: null, workouts: [] })))).toContain('Sem plano ativo.');
  });
  it('mostra o roteiro, o aparelho e o que a pessoa contou', () => {
    const at = new Date(2026, 11, 23, 19, 5).getTime();
    const text = testReport(input(data(), { android: ['Xiaomi'], note: ' travou no fim ', marks: { 'rest.end.locked': at, 'rest.plus.locked': at, 'watch.off': at, 'watch.again': at } }));
    expect(text).toContain('== O que a pessoa contou\ntravou no fim');
    expect(text).toContain('== Aparelho\nXiaomi');
    expect(text).toContain('[feito 2026-12-23 19:05] Deixar um descanso acabar com a tela bloqueada');
    expect(text).toContain('[parte: 1 de 3] Tocar em −15s, +15s e Pular');
    expect(text).toContain('[falta] Restaurar um backup');
    expect(text).toMatch(/Roteiro de teste: 2 de \d+/);
  });
  it('o que vem depois conta o treino de hoje e diz a data', () => {
    const text = testReport(input(data({ workouts: [done('2026-12-14', 12, 40, 'a'), done('2026-12-23', 9, 42.5, 'b')] })));
    const next = text.slice(text.indexOf('== O que o app vai sugerir'));
    expect(next).toContain('SEG 28/12 · ');
    expect(next).toContain('última: 9 · 9 · 9');
  });
  it('percentis', () => {
    expect(percentiles([5, 1, 3, 2, 4])).toEqual({ p50: 3, p95: 5 });
    expect(percentiles([])).toEqual({ p50: 0, p95: 0 });
  });
});
