// Y26: atualizar o plano depois do treino.
import { describe, expect, it } from 'vitest';
import { applyPlanChanges, describeChange, planChanges } from './plan-diff';
import { planExercise, samplePlan } from './testing';
import type { Workout, WorkoutEntry, WorkoutSet } from './model';
import { normalizeExerciseName } from './text';

const plan = samplePlan(() => [
  planExercise('e1', 'Supino Reto', { sets: 3, reps: 10 }),
  planExercise('e2', 'Remada Cavalinho', { sets: 3, reps: 10 }),
  planExercise('e3', 'Rosca Direta', { sets: 3, reps: 12, repMin: 10, repMax: 12 }),
  planExercise('e4', 'Prancha', { mode: 'time', seconds: 45 }),
  planExercise('e5', 'Elevação Lateral', { lockWeight: true, weight: 8 }),
  planExercise('e6', 'Abdominal', { optional: true }),
  planExercise('e7', 'Panturrilha')
]);
const sets = (pairs: [number, number][], extra: Partial<WorkoutSet> = {}): WorkoutSet[] => pairs.map(([reps, weight]) => ({ reps, weight, kind: 'work', ...extra }));
const entry = (slot: string | undefined, name: string, s: WorkoutSet[], extra: Partial<WorkoutEntry> = {}): WorkoutEntry =>
  ({ key: normalizeExerciseName(name), name, mode: 'reps', sets: s, ...(slot ? { slot } : {}), ...extra });
const w = (entries: WorkoutEntry[]): Workout => ({ id: 'w1', date: '2026-12-07', planId: 'p1', dayKey: 'SEG', source: 'app', entries });

describe('Y26: o que saiu diferente do plano', () => {
  it('troca, séries, repetições fora da faixa, tempo, carga travada e o que ficou de fora', () => {
    const done = w([
      entry('e1', 'Supino Reto', [{ reps: 10, weight: 40, kind: 'warmup' }, ...sets([[6, 60], [6, 60], [6, 60], [6, 60]])]),
      entry('e2', 'Remada Curvada', sets([[10, 50], [10, 50], [10, 50]])),
      entry('e3', 'Rosca Direta', sets([[11, 14], [11, 14], [11, 14]])),
      entry('e4', 'Prancha', sets([[60, 0], [60, 0], [60, 0]]), { mode: 'time' }),
      entry('e5', 'Elevação Lateral', sets([[12, 10], [12, 10], [12, 10]])),
      entry(undefined, 'Crucifixo', sets([[12, 20]]), { added: true })
    ]);
    const changes = planChanges(plan, done);
    expect(changes.map(describeChange)).toEqual([
      'Supino Reto: 3 → 4 séries',
      'Supino Reto: 10 → 6 repetições',
      'Remada Cavalinho → Remada Curvada',
      'Prancha: 45 → 60 s',
      'Elevação Lateral: carga travada 8 kg → 10 kg',
      // o opcional (Abdominal) não conta; a rosca ficou dentro da faixa
      'Panturrilha: ficou de fora. Tirar do plano'
    ]);
  });

  it('igual ao plano, de outro plano ou sem o dia: nada a mostrar; diferença pequena de repetições também não', () => {
    // feito como manda o plano: 3 séries de 10 (a rosca no topo da faixa), a prancha com 45 s
    const same = w(plan.days.SEG.exercises.filter(e => !e.optional).map(e => entry(e.id, e.name, sets(Array.from({ length: e.sets }, () => [e.mode === 'time' ? e.seconds! : e.reps, e.weight] as [number, number])), { mode: e.mode })));
    expect(planChanges(plan, same)).toEqual([]);
    expect(planChanges(plan, w([]))).toHaveLength(6);
    expect(planChanges(plan, { ...same, planId: 'outro' })).toEqual([]);
    expect(planChanges(undefined, same)).toEqual([]);
    const small = planChanges(plan, w([entry('e1', 'Supino Reto', sets([[8, 60], [8, 60], [8, 60]]))]));
    expect(small.filter(c => c.kind !== 'dropped')).toEqual([]); // 8 contra 10 fixo: dia a dia
  });

  it('leva só o que foi marcado; o trocado vira reserva; plano mudado no meio tempo é pulado', () => {
    const done = w([
      entry('e1', 'Supino Reto', sets([[6, 60], [6, 60], [6, 60], [6, 60]])),
      entry('e2', 'Remada Curvada', sets([[10, 50], [10, 50], [10, 50]]))
    ]);
    const changes = planChanges(plan, done);
    const pick = changes.filter(c => c.kind === 'swap' || c.kind === 'sets' || c.id === 'dropped-e7');
    const next = applyPlanChanges(plan, 'SEG', pick, { workouts: [] });
    const day = next.days.SEG.exercises;
    expect(day.find(e => e.id === 'e1')).toMatchObject({ sets: 4, reps: 10 });
    expect(day.find(e => e.id === 'e2')).toMatchObject({ name: 'Remada Curvada', sets: 3, alternatives: [{ name: 'Remada Cavalinho' }] });
    expect(day.some(e => e.id === 'e7')).toBe(false);
    expect(day.some(e => e.id === 'e3')).toBe(true); // ficou de fora, mas não foi marcado
    // já trocado no plano (pelo treino): a troca não se repete
    expect(applyPlanChanges(next, 'SEG', pick, { workouts: [] }).days.SEG.exercises.find(e => e.id === 'e2')!.name).toBe('Remada Curvada');
  });
});
