// Recuperação por músculo (M29, V15), equilíbrio entre exercícios (M44), 5/3/1 (Y36), juntar
// outro dia ao treino (M48).
import { describe, expect, it } from 'vitest';
import { liftBalance } from './lift-balance';
import type { Workout } from './model';
import { planChanges } from './plan-diff';
import { muscleRecovery, recoveryTip } from './recovery';
import { joinDay, sessionToWorkout, startSession } from './session';
import { planExercise, sampleData, samplePlan } from './testing';
import { suggestTm, wendlerPosition, wendlerSets, weekText } from './wendler';

const entry = (name: string, sets: [number, number][]) => ({ key: name.toLowerCase(), name, mode: 'reps' as const, sets: sets.map(([reps, weight]) => ({ reps, weight, kind: 'work' as const })) });
const w = (date: string, endedAt: string, entries: Workout['entries']): Workout => ({ id: `w-${date}-${entries[0]?.name}`, date, endedAt, source: 'app', entries });

describe('M29 e V15: recuperação por músculo', () => {
  const data = sampleData({
    workouts: [w('2026-12-08', '2026-12-08T19:00:00', [entry('Supino Reto (Barra)', [[10, 60], [10, 60], [10, 60], [10, 60]]), entry('Crucifixo com Halteres', [[12, 14], [12, 14], [12, 14], [12, 14]])])]
  });

  it('o peito cansa mais que o tríceps (que só ajudou) e volta com o tempo', () => {
    const at = (iso: string) => Object.fromEntries(muscleRecovery(data, new Date(iso)).map(r => [r.group, r]));
    const next = at('2026-12-09T09:00:00');
    expect(next['Peito']!.pct).toBeLessThan(next['Tríceps']!.pct);
    expect(next['Peito']!.status).toBe('cansado');
    expect(next['Costas']!).toMatchObject({ pct: 100, status: 'recuperado', readyAt: null });
    expect(at('2026-12-10T09:00:00')['Peito']!.pct).toBeGreaterThan(next['Peito']!.pct);
    expect(at('2026-12-12T09:00:00')['Peito']!).toMatchObject({ pct: 100, status: 'recuperado' });
  });

  it('a dica fala só dos grupos do treino de hoje que ainda estão abaixo de 70%', () => {
    const now = new Date('2026-12-09T09:00:00');
    const rec = muscleRecovery(data, now);
    expect(recoveryTip(rec, ['Peito', 'Ombro'], now)).toMatch(/^Peito ainda se recupera do treino de ontem \(\d+%\)/);
    expect(recoveryTip(rec, ['Costas', 'Bíceps'], now)).toBeNull();
  });
});

describe('M44: equilíbrio entre exercícios', () => {
  it('aponta o lado fraco do par e deixa em paz o que está na proporção', () => {
    const workouts = [w('2026-12-01', '2026-12-01T19:00:00', [
      entry('Supino Reto (Barra)', [[5, 100]]), entry('Remada Curvada (Barra)', [[5, 60]]),
      entry('Agachamento Livre (Barra)', [[5, 120]]), entry('Levantamento Terra (Barra)', [[5, 145]])
    ])];
    const pairs = liftBalance(workouts, '2026-12-09');
    const row = pairs.find(p => p.b === 'remada')!;
    expect(row.weaker).toBe('remada');
    expect(row.text).toMatch(/^Remada curvada uns \d+% abaixo do comum para o seu supino reto/);
    expect(pairs.find(p => p.b === 'terra')!.weaker).toBeNull();
    expect(pairs.some(p => p.b === 'desenvolvimento')).toBe(false); // sem desenvolvimento, sem par
    expect(liftBalance(workouts, '2027-06-01')).toEqual([]); // fora dos 4 meses
  });
});

describe('Y36: 5/3/1 pela carga máxima de treino', () => {
  it('as séries da semana saem da TM, a última é a "+"; o deload não tem "+"', () => {
    expect(wendlerSets(100, 1).map(s => [s.weight, s.reps, !!s.amrap])).toEqual([[65, 5, false], [75, 5, false], [85, 5, true]]);
    expect(wendlerSets(100, 3).map(s => s.weight)).toEqual([75, 85, 95]);
    expect(wendlerSets(100, 4).some(s => s.amrap)).toBe(false);
    expect(weekText(2)).toBe('70% × 3, 80% × 3, 90% × 3+');
  });

  it('a semana anda a cada treino feito desde a TM; o treino abre com ela', () => {
    const plan = samplePlan(() => [planExercise('a', 'Supino', { tm: 100, tmSince: '2026-12-01' })]);
    const done = (date: string): Workout => ({ ...w(date, `${date}T19:00:00`, [{ ...entry('Supino', [[5, 65], [5, 65], [5, 65]]), slot: 'a' }]), planId: 'p1', dayKey: 'QUA' });
    const workouts = [done('2026-11-28'), done('2026-12-02'), done('2026-12-04')];
    expect(wendlerPosition(workouts, plan, 'QUA', plan.days.QUA.exercises[0]!, '2026-12-09')).toEqual({ week: 3, cycle: 0 });
    const s = startSession(sampleData({ plans: { p1: plan }, workouts }), 'p1', 'QUA', new Date(2026, 11, 9, 18), 's1')!;
    expect(s.exercises[0]!.sets.map(x => x.weight)).toEqual([75, 85, 95]);
    expect(s.exercises[0]!.progression?.reason).toBe('5/3/1 · treino 3 de 4 do ciclo (75% × 5, 85% × 3, 95% × 1+) · TM 100 kg');
    expect(suggestTm(workouts, { name: 'Supino', weight: 40 })).toBe(67.5); // 90% de 65 × (1 + 5/30)
    expect(suggestTm([], { name: 'Supino', weight: 40 })).toBe(40);
  });
});

describe('M48: juntar outro dia ao treino', () => {
  const plan = samplePlan(day => (day === 'SAB'
    ? [planExercise('e1', 'Abdominal Supra'), planExercise('e2', 'Supino Reto')]
    : [planExercise('e1', 'Supino Reto'), planExercise('e2', 'Remada Curvada')]));
  plan.days.SAB = { ...plan.days.SAB, name: 'Sábado: Abdômen' };
  const data = sampleData({ plans: { p1: plan } });

  it('põe no fim o que ainda não está, ligado ao dia de origem, e o nome leva os dois', () => {
    const s = startSession(data, 'p1', 'QUA', new Date(2026, 11, 9, 18), 's1')!;
    const j = joinDay(s, data, 'SAB');
    expect(j.exercises.map(e => [e.name, e.fromDay ?? null])).toEqual([['Supino Reto', null], ['Remada Curvada', null], ['Abdominal Supra', 'SAB']]);
    expect(j.dayName).toMatch(/ \+ Abdômen$/);
    expect(joinDay(j, data, 'SAB')).toBe(j); // de novo, nada
    expect(joinDay(s, data, 'QUA')).toBe(s); // o próprio dia, nada
  });

  it('no treino salvo, a entrada juntada guarda o dia dela e fica fora das diferenças do plano e das sobras', () => {
    const j = joinDay(startSession(data, 'p1', 'QUA', new Date(2026, 11, 9, 18), 's1')!, data, 'SAB');
    const done = { ...j, exercises: j.exercises.map((e, i) => (i === 2 ? { ...e, sets: e.sets.slice(0, 1).map(x => ({ ...x, done: true })) } : { ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) };
    const saved = sessionToWorkout(done, new Date(2026, 11, 9, 19))!;
    expect(saved.entries[2]).toMatchObject({ slot: 'e1', slotDay: 'SAB' });
    expect(planChanges(plan, saved).some(c => 'name' in c && c.name === 'Abdominal Supra')).toBe(false);
    const skipped = sessionToWorkout({ ...done, exercises: done.exercises.map((e, i) => (i === 2 ? j.exercises[2]! : e)) }, new Date(2026, 11, 9, 19))!;
    expect(skipped.skipped).toBeUndefined();
  });
});
