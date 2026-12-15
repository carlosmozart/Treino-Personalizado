// Plano no papel: importar juntando (M23), PDF com as figuras (V18), segundo treino fixo do dia
// (Y37) e juntar um dia de outro plano ao treino (M48).
import { describe, expect, it } from 'vitest';
import { finishWorkout } from '../../domain/actions';
import type { Plan } from '../../domain/model';
import { planChanges } from '../../domain/plan-diff';
import { mergePlan } from '../../domain/plan-merge';
import { exportPlan, readPlanFile, uniquePlanName } from '../../domain/plan-share';
import { joinDay, lightenSession, reopenSession, sessionToWorkout, startSession, type ActiveSession } from '../../domain/session';
import { planExercise, sampleData, samplePlan } from '../../domain/testing';
import { pdfFromJpegs } from './pdf-writer';
import { planPrintDays, prescription } from './plan-print';

const emptyDays = (plan: Plan, keys: string[]) => {
  for (const k of keys) plan.days[k as keyof Plan['days']] = { name: '', focus: '', optional: false, exercises: [] };
  return plan;
};

describe('M23: importar juntando com o plano atual', () => {
  it('dia vazio recebe o treino inteiro; dia com treino ganha só o que falta, no fim', () => {
    const mine = emptyDays(samplePlan(() => [planExercise('e1', 'Supino Reto'), planExercise('e2', 'Remada Curvada')]), ['SAB']);
    const theirs = samplePlan(day => (day === 'SEG'
      ? [planExercise('n1', 'supino reto'), planExercise('n2', 'Crucifixo', { superset: 'a' })]
      : day === 'SAB' ? [planExercise('n3', 'Prancha')] : []));
    theirs.days.SAB = { ...theirs.days.SAB, name: 'Sábado: Core', second: 'SEG' };
    const { plan, report } = mergePlan(mine, theirs);
    expect(plan.days.SEG.exercises.map(e => [e.name, e.superset ?? null])).toEqual([['Supino Reto', null], ['Remada Curvada', null], ['Crucifixo', 'importado-a']]);
    expect(plan.days.SAB).toMatchObject({ name: 'Sábado: Core', exercises: [{ name: 'Prancha' }] });
    expect(plan.days.SAB.second).toBeUndefined();
    expect(report).toEqual([{ day: 'SEG', filled: false, added: 1, skipped: 1 }, { day: 'SAB', filled: true, added: 1, skipped: 0 }]);
    expect(plan.id).toBe(mine.id);
  });

  it('respeita o limite de exercícios do dia e põe na rotação o treino que encheu um dia vazio', () => {
    const mine = emptyDays(samplePlan(() => Array.from({ length: 9 }, (_, i) => planExercise(`e${i}`, `Exercício ${i}`))), ['QUI', 'SEX', 'SAB']);
    mine.rotation = { order: ['SEG', 'TER', 'QUA'], perWeek: 3 };
    const theirs = samplePlan(day => (day === 'SEG' ? [planExercise('a', 'Novo 1'), planExercise('b', 'Novo 2')] : day === 'QUI' ? [planExercise('c', 'Novo 3')] : []));
    const { plan, report } = mergePlan(mine, theirs);
    expect(plan.days.SEG.exercises).toHaveLength(10);
    expect(report[0]).toEqual({ day: 'SEG', filled: false, added: 1, skipped: 1 });
    expect(plan.rotation?.order).toEqual(['SEG', 'TER', 'QUA', 'QUI']);
  });
});

describe('Y37: segundo treino fixo do dia', () => {
  it('vai e volta no arquivo do plano; aponta só para outro dia', () => {
    const plan = samplePlan();
    plan.days.SEG = { ...plan.days.SEG, second: 'SAB' };
    plan.days.TER = { ...plan.days.TER, second: 'TER' };
    let n = 0;
    const r = readPlanFile(JSON.stringify(exportPlan(plan, false)), '2026-12-10', p => `${p}-${n++}`);
    if ('error' in r) throw new Error(r.error);
    expect(r.plan.days.SEG.second).toBe('SAB');
    expect(r.plan.days.TER.second).toBeUndefined();
  });

  it('terminar o segundo treino não troca o dia da presença', () => {
    const data = sampleData();
    const at = new Date(2026, 11, 7, 7);
    const first = startSession(data, 'p1', 'SEG', at, 's1')!;
    const done = (s: typeof first) => ({ ...s, exercises: s.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) });
    const r1 = finishWorkout(data, done(first), new Date(2026, 11, 7, 8));
    if (r1.kind !== 'saved') throw new Error(r1.kind);
    const second = startSession(r1.data, 'p1', 'SAB', new Date(2026, 11, 7, 18), 's2')!;
    const r2 = finishWorkout(r1.data, done(second), new Date(2026, 11, 7, 19));
    if (r2.kind !== 'saved') throw new Error(r2.kind);
    expect(r2.data.checkins['2026-12-07']).toEqual({ dayKey: 'SEG' });
    expect(r2.data.workouts.filter(w => w.date === '2026-12-07').map(w => w.dayKey)).toEqual(['SEG', 'SAB']);
  });
});

describe('V18: o plano no papel', () => {
  it('a prescrição de cada tipo de exercício', () => {
    expect(prescription(planExercise('a', 'Supino', { sets: 4, repMin: 8, repMax: 12, weight: 60, restSeconds: 90 }))).toBe('4 × 8–12 · 60 kg · descanso 90 s');
    expect(prescription(planExercise('a', 'Supino', { tm: 100, toFailure: true }))).toBe('3 × 10 · 5/3/1, TM 100 kg');
    expect(prescription(planExercise('a', 'Prancha', { mode: 'time', sets: 3, seconds: 45, weight: 0 }))).toBe('3 × 45 s');
    expect(prescription(planExercise('a', 'Esteira', { mode: 'cardio', minutes: 20, km: 2.5 }))).toBe('20 min · 2,5 km');
    expect(prescription(planExercise('a', 'Crucifixo', { weight: 0, superset: 'x', optional: true, toFailure: true }))).toBe('3 × 10 · última até a falha · superset com o vizinho · opcional');
  });

  it('os treinos na ordem do plano, com o dia da semana, o segundo treino e a figura', () => {
    const plan = emptyDays(samplePlan(() => [planExercise('e1', 'Supino Reto (Barra)', { tip: 'Escápulas juntas' })]), ['TER', 'QUA', 'QUI', 'SEX']);
    plan.days.SEG = { ...plan.days.SEG, name: 'Push', focus: 'peito', second: 'SAB' };
    const days = planPrintDays(plan);
    expect(days.map(d => d.title)).toEqual(['Segunda: Push', 'Sábado: Treino SAB']);
    expect(days[0]!.subtitle).toBe('peito · depois, no mesmo dia: Sábado: Treino SAB');
    expect(days[0]!.rows[0]).toMatchObject({ name: 'Supino Reto (Barra)', tip: 'Escápulas juntas' });
    expect(days[0]!.rows[0]!.illustration).toBeTruthy();
    plan.rotation = { order: ['SAB', 'rest', 'SEG'], perWeek: 2 };
    expect(planPrintDays(plan).map(d => d.title)).toEqual(['Treino SAB', 'Push']);
  });

  it('o PDF tem uma página por imagem e a tabela de posições aponta para cada objeto', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const bytes = pdfFromJpegs([{ jpeg, width: 10, height: 14 }, { jpeg, width: 10, height: 14 }], 'Plano Força');
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text.match(/\/Subtype \/Image/g)).toHaveLength(2);
    expect(text).toContain('/Title <FEFF0050006C0061006E006F00200046006F007200E70061>'); // Plano Força
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map(m => Number(m[1]));
    expect(offsets).toHaveLength(9);
    offsets.forEach((o, i) => expect(text.slice(o).startsWith(`${i + 1} 0 obj\n`)).toBe(true));
  });
});

describe('M48: juntar um dia de outro plano', () => {
  const core = samplePlan(() => [planExercise('e1', 'Prancha'), planExercise('e2', 'Supino Reto')]);
  core.id = 'p2';
  core.name = 'Core';
  const data = sampleData({ plans: { p1: samplePlan(), p2: core } });

  it('entra ligado ao plano e ao dia de origem; fica fora das diferenças do plano do treino', () => {
    const s = startSession(data, 'p1', 'SEG', new Date(2026, 11, 7, 18), 's1')!;
    const j = joinDay(s, data, 'SEG', 'p2');
    expect(j.exercises.map(e => [e.name, e.fromPlan ?? null, e.fromDay ?? null])).toEqual([['Supino Reto', null, null], ['Remada Curvada', null, null], ['Prancha', 'p2', 'SEG']]);
    expect(joinDay(j, data, 'SEG', 'p2')).toBe(j);
    expect(joinDay(j, data, 'SEG')).toBe(j); // o próprio dia do plano do treino, nada
    const done = { ...j, exercises: j.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true, reps: x.reps + 2 })) })) };
    const w = sessionToWorkout(done, new Date(2026, 11, 7, 19))!;
    expect(w.entries[2]).toMatchObject({ slot: 'e1', slotDay: 'SEG', slotPlan: 'p2' });
    expect(planChanges(data.plans.p1!, w).some(c => 'name' in c && c.name === 'Prancha')).toBe(false);
  });
});

describe('revisão antes da 3.42.0', () => {
  const core = samplePlan(() => [planExercise('e1', 'Prancha')]);
  core.id = 'p2';
  const data = sampleData({ plans: { p1: samplePlan(), p2: core } });
  const doneAll = (s: ActiveSession) => ({ ...s, exercises: s.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) });

  it('reabrir um treino com dia juntado de outro plano mantém a ligação e a marca do dia juntado', () => {
    const s = joinDay(startSession(data, 'p1', 'SEG', new Date(2026, 11, 7, 18), 's1')!, data, 'SEG', 'p2');
    const w = sessionToWorkout(doneAll(s), new Date(2026, 11, 7, 19))!;
    const r = reopenSession(data, { ...w, startedAt: '2026-12-07T18:00:00.000Z' }, new Date(2026, 11, 7, 20))!;
    expect(r.exercises[2]).toMatchObject({ name: 'Prancha', slotId: 'e1', fromDay: 'SEG', fromPlan: 'p2' });
    expect(r.joined).toEqual(['p2:SEG']);
    expect(joinDay(r, data, 'SEG', 'p2')).toBe(r);
  });

  it('no treino mais leve, as séries a menos não viram sugestão para o plano', () => {
    const plan = samplePlan(() => [planExercise('e1', 'Supino Reto', { sets: 4 })]);
    const d = sampleData({ plans: { p1: plan } });
    const s = lightenSession(startSession(d, 'p1', 'SEG', new Date(2026, 11, 7, 18), 's1')!, 'series', d.settings);
    const w = sessionToWorkout(doneAll(s), new Date(2026, 11, 7, 19))!;
    expect(w.light).toBe('series');
    expect(planChanges(plan, w)).toEqual([]);
    const { light: _light, ...normal } = w;
    expect(planChanges(plan, normal).map(c => c.kind)).toEqual(['sets']);
  });

  it('a última série até a falha do plano não impede ver as repetições das outras', () => {
    const plan = samplePlan(() => [planExercise('e1', 'Supino Reto', { sets: 3, reps: 10, toFailure: true })]);
    const d = sampleData({ plans: { p1: plan } });
    const s = startSession(d, 'p1', 'SEG', new Date(2026, 11, 7, 18), 's1')!;
    const done = { ...s, exercises: s.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true, reps: x.amrap ? 15 : 13 })) })) };
    const w = sessionToWorkout(done, new Date(2026, 11, 7, 19))!;
    expect(planChanges(plan, w).map(c => [c.kind, 'to' in c ? c.to : null])).toEqual([['reps', '13']]);
  });
});

describe('Y46: importar um plano com um nome que você já tem', () => {
  it('o novo ganha um número, sem repetir', () => {
    expect(uniquePlanName('Core', ['ABC 3×'])).toBe('Core');
    expect(uniquePlanName('ABC 3×', ['abc 3×'])).toBe('ABC 3× (2)');
    expect(uniquePlanName('ABC 3×', ['ABC 3×', 'ABC 3× (2)'])).toBe('ABC 3× (3)');
    expect(uniquePlanName('ABC 3× (2)', ['ABC 3×', 'ABC 3× (2)'])).toBe('ABC 3× (3)');
  });
});
