// Rápidos do treino: pausa no superset (Y33), série até a falha no plano (Y34), progressão pela
// reserva (Y23), rampa de aquecimento própria (Y7) e imagem com todas as séries (Y35).
import { describe, expect, it } from 'vitest';
import type { Workout } from './model';
import { restAlarmBody } from './next-set';
import { suggestProgression } from './progression';
import { markToFailure, restAfterMark, startSession, toggleFailure, sessionToWorkout } from './session';
import { planExercise, sampleData, samplePlan, workout } from './testing';
import { cleanRamp, warmupConfig, warmupRamp } from './warmup';
import { setLabels } from './workout-card';

const SETTINGS = { restSeconds: 90 };
const now = new Date(2026, 9, 7, 10); // quarta

describe('Y33: pausa entre os exercícios do superset', () => {
  const plan = samplePlan(() => [
    planExercise('a', 'Supino Reto', { superset: 'x', supersetRest: 30 }),
    planExercise('b', 'Remada Curvada', { superset: 'x' }),
    planExercise('c', 'Rosca Direta')
  ]);
  const s = startSession(sampleData({ plans: { p1: plan } }), 'p1', 'QUA', now, 's1')!;

  it('no meio da rodada, a pausa curta e o parceiro; no fim, o descanso normal', () => {
    expect(s.exercises[0]!.supersetRest).toBe(30);
    expect(restAfterMark(s, 0, 0, SETTINGS)).toEqual({ seconds: 30, goTo: 1 });
    expect(restAfterMark(s, 1, 0, SETTINGS)).toEqual({ seconds: 90, goTo: null });
    expect(restAfterMark(s, 2, 0, SETTINGS)).toEqual({ seconds: 90, goTo: null });
  });

  it('sem pausa no plano vai direto; o aviso da pausa fala do parceiro', () => {
    const direct = { ...s, exercises: s.exercises.map((e, i) => (i === 0 ? { ...e, supersetRest: undefined } : e)) } as typeof s;
    expect(restAfterMark(direct, 0, 0, SETTINGS)).toEqual({ seconds: 0, goTo: 1 });
    const marked = { ...s, exercises: s.exercises.map((e, i) => (i === 0 ? { ...e, sets: e.sets.map((x, j) => (j === 0 ? { ...x, done: true } : x)) } : e)) };
    expect(restAlarmBody(marked, 0)).toMatch(/^Próxima: Remada Curvada/);
    expect(restAlarmBody(marked, 1)).toMatch(/^Próxima: Supino Reto/); // fim da rodada volta ao começo
  });
});

describe('Y34: última série até a falha pelo plano', () => {
  it('o treino abre com a última série normal marcada; desmarcar tira as duas marcas', () => {
    const plan = samplePlan(() => [planExercise('a', 'Supino Reto', { toFailure: true, finisher: { technique: 'drop', sets: 1 } })]);
    const s = startSession(sampleData({ plans: { p1: plan } }), 'p1', 'QUA', now, 's1')!;
    const sets = s.exercises[0]!.sets;
    expect(sets.map(x => [!!x.amrap, x.technique ?? null])).toEqual([[false, null], [true, null], [false, 'drop']]);
    const off = toggleFailure(s, 0, 1).exercises[0]!.sets[1]!;
    expect(off.failure).toBeUndefined();
    expect(off.amrap).toBeUndefined();
    expect(markToFailure(sets, undefined)).toBe(sets);
  });

  it('a falha do plano vai para o histórico e não segura a subida de carga', () => {
    const plan = samplePlan(() => [planExercise('a', 'Supino', { toFailure: true })]);
    const s = startSession(sampleData({ plans: { p1: plan } }), 'p1', 'QUA', now, 's1')!;
    const done = { ...s, exercises: s.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) };
    const w = sessionToWorkout(done, new Date(2026, 9, 7, 11))!;
    expect(w.entries[0]!.sets[2]).toMatchObject({ failure: true, amrap: true });
    const base = workout('2026-10-01', 'Supino', [[10, 20], [10, 20], [10, 20]]);
    const planned: Workout = { ...base, entries: [{ ...base.entries[0]!, sets: base.entries[0]!.sets.map((x, i) => (i === 2 ? { ...x, failure: true as const, amrap: true as const } : x)) }] };
    const unplanned: Workout = { ...base, entries: [{ ...base.entries[0]!, sets: base.entries[0]!.sets.map((x, i) => (i === 2 ? { ...x, failure: true as const } : x)) }] };
    expect(suggestProgression([planned], 'supino', planExercise('e', 'Supino'), '2026-10-10')!.kind).toBe('up');
    expect(suggestProgression([unplanned], 'supino', planExercise('e', 'Supino'), '2026-10-10')!.kind).toBe('keep');
  });
});

describe('Y23: progressão pela reserva', () => {
  const withRpe = (rpes: (number | undefined)[]) => {
    const base = workout('2026-10-01', 'Supino', [[10, 40], [10, 40], [10, 40]]);
    return { ...base, entries: [{ ...base.entries[0]!, sets: base.entries[0]!.sets.map((x, i) => (rpes[i] ? { ...x, rpe: rpes[i] } : x)) }] };
  };
  const sug = (w: Workout) => suggestProgression([w], 'supino', planExercise('e', 'Supino'), '2026-10-10')!;

  it('reserva de sobra em todas sobe dois degraus; sem anotar, um', () => {
    expect(sug(withRpe([6, 7, 7]))).toMatchObject({ kind: 'up', weight: 45 });
    expect(sug(withRpe([6, 7, 7])).reason).toContain('RIR 3+');
    expect(sug(withRpe([]))).toMatchObject({ kind: 'up', weight: 42.5 });
    expect(sug(withRpe([6, 7, undefined]))).toMatchObject({ kind: 'up', weight: 42.5 }); // uma sem anotar: um degrau
    expect(sug(withRpe([7, 8, 8]))).toMatchObject({ kind: 'up', weight: 42.5 });
  });

  it('RPE 10 (sem reserva) no topo mantém a carga', () => {
    expect(sug(withRpe([8, 9, 10]))).toMatchObject({ kind: 'keep', weight: 40 });
    expect(sug(withRpe([8, 9, 10])).reason).toContain('sem reserva');
  });
});

describe('Y7: rampa de aquecimento própria', () => {
  it('limpa, ordena e limita os passos', () => {
    expect(cleanRamp([{ pct: 70, reps: 3 }, { pct: 50, reps: 5 }, { pct: 50, reps: 4 }, { pct: 5, reps: 8 }, { pct: 90, reps: 0 }])).toEqual([{ pct: 50, reps: 5 }, { pct: 70, reps: 3 }]);
    expect(cleanRamp([])).toBeNull();
    expect(cleanRamp(undefined)).toBeNull();
  });

  it('a rampa usa os passos do Perfil, guardados no jeito do exercício', () => {
    const cfg = warmupConfig('Supino Reto (Barra)', { warmupRamp: [{ pct: 50, reps: 5 }, { pct: 75, reps: 2 }] });
    expect(cfg.ramp).toEqual([{ pct: 50, reps: 5 }, { pct: 75, reps: 2 }]);
    expect(warmupRamp(100, cfg)).toEqual([{ reps: 10, weight: 20 }, { reps: 5, weight: 50 }, { reps: 2, weight: 75 }]);
    // sem escolha, a de sempre
    expect(warmupRamp(100, warmupConfig('Supino Reto (Barra)', {})).map(r => r.weight)).toEqual([20, 40, 60, 80]);
  });
});

describe('Y35: cada série no texto da imagem', () => {
  it('carga × reps, tempo, peso do corpo, técnica, falha e RPE', () => {
    const w = workout('2026-10-01', 'Supino', [[10, 40], [8, 40]]);
    const e = { ...w.entries[0]!, sets: [...w.entries[0]!.sets, { reps: 6, weight: 32.5, kind: 'work' as const, technique: 'drop' as const, failure: true as const, rpe: 9.5 }, { reps: 10, weight: 20, kind: 'warmup' as const }] };
    expect(setLabels(e)).toEqual(['40 kg × 10', '40 kg × 8', '32,5 kg × 6 · drop · falha · RPE 9,5']);
    expect(setLabels({ key: 'p', name: 'Prancha', mode: 'time', sets: [{ reps: 45, weight: 0, kind: 'work' }] })).toEqual(['45 s']);
    expect(setLabels({ key: 'b', name: 'Barra Fixa', mode: 'reps', sets: [{ reps: 1, weight: 0, kind: 'work' }, { reps: 8, weight: 0, kind: 'work' }] })).toEqual(['1 rep', '8 reps']);
  });
});
