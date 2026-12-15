// Séries novas: back-off (Y40), falha em várias séries (Y41), segurar cada repetição (Y42) e faixa
// do 1RM (Y39).
import { describe, expect, it } from 'vitest';
import { suggestProgression } from './progression';
import { sessionToWorkout, startSession } from './session';
import { planExercise, sampleData, samplePlan, workout } from './testing';
import { backoffWeight, failurePositions, failureText, markFailures, normalizeFailure, repHoldPhase } from './set-schemes';
import { e1rmRange } from './strength';
import { exportPlan, readPlanFile } from './plan-share';
import { prescription } from '../features/plan/plan-print';
import { summary } from '../features/plan/PlanExerciseRow';
import type { SessionSet } from './session-types';

const now = new Date(2026, 9, 7, 10); // quarta
const BAR = { bar: 20, step: 2.5 };
const HALTER = { bar: null, step: 2.5 };

describe('Y40: série principal e back-off em porcentagem', () => {
  it('a carga do back-off cai num peso que dá para montar, nunca acima da principal', () => {
    expect(backoffWeight(100, 85, BAR)).toBe(85);
    expect(backoffWeight(102.5, 85, BAR)).toBe(87.5); // 87,125 → 87,5
    expect(backoffWeight(30, 85, HALTER)).toBe(25); // 25,5 → 25
    expect(backoffWeight(16, 85, HALTER)).toBe(13.5); // halter leve: de meio em meio quilo
    expect(backoffWeight(20, 80, BAR)).toBe(20); // abaixo da barra, a barra
    expect(backoffWeight(80, 85, BAR, [50, 60, 70, 80])).toBe(70); // 68 → o pino mais perto
  });

  it('o treino abre com a principal e as outras mais leves, com as próprias repetições', () => {
    const plan = samplePlan(() => [planExercise('a', 'Supino Reto (Barra)', { sets: 3, reps: 5, weight: 100, backoff: { percent: 85, reps: 8 } })]);
    const s = startSession(sampleData({ plans: { p1: plan } }), 'p1', 'QUA', now, 's1')!;
    expect(s.exercises[0]!.sets.filter(x => x.kind === 'work').map(x => [x.weight, x.reps, !!x.backoff])).toEqual([[100, 5, false], [85, 8, true], [85, 8, true]]);
    const done = { ...s, exercises: s.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) };
    const w = sessionToWorkout(done, new Date(2026, 9, 7, 11))!;
    expect(w.entries[0]!.sets.filter(x => x.kind === 'work').map(x => !!x.backoff)).toEqual([false, true, true]);
  });

  it('só a principal decide a progressão (o back-off mais leve não puxa a carga para baixo)', () => {
    const last = workout('2026-09-28', 'Supino Reto (Barra)', [[5, 100], [8, 85], [8, 85]]);
    last.entries[0]!.sets[1]!.backoff = true;
    last.entries[0]!.sets[2]!.backoff = true;
    const target = { sets: 3, reps: 5, weight: 100, linear: true, backoff: { percent: 85, reps: 8 } };
    const p = suggestProgression([last], 'supino reto (barra)', target, '2026-10-07')!;
    expect(p).toMatchObject({ kind: 'up', weight: 102.5 });
    expect(p.reason).toBe('+2,5 kg: 5 reps na série principal.');
    // o treino seguinte abre na principal da última vez, não no back-off
    const plan = samplePlan(() => [planExercise('a', 'Supino Reto (Barra)', { sets: 3, reps: 5, weight: 100, backoff: { percent: 85, reps: 8 } })]);
    const s = startSession(sampleData({ plans: { p1: plan }, workouts: [last], settings: { ...sampleData().settings, loadSource: 'last' } }), 'p1', 'QUA', now, 's1')!;
    expect(s.exercises[0]!.sets.filter(x => x.kind === 'work')[0]!.weight).toBe(100);
  });

  it('a linha do plano e o papel mostram a principal e o back-off', () => {
    const ex = planExercise('a', 'Supino Reto (Barra)', { sets: 3, reps: 5, weight: 100, backoff: { percent: 85, reps: 8 } });
    expect(summary(ex, 90)).toBe('1 × 5 + 2 × 8 a 85% · 100 kg');
    expect(prescription(ex)).toBe('1 × 5 + 2 × 8 a 85% · 100 kg');
    expect(summary({ ...ex, backoff: { percent: 80 } }, 90)).toBe('1 × 5 + 2 × 5 a 80% · 100 kg');
  });
});

describe('Y41: até a falha em nenhuma, na última, em todas ou nas escolhidas', () => {
  const sets = (n: number): SessionSet[] => Array.from({ length: n }, () => ({ reps: 10, weight: 50, kind: 'work' as const, done: false }));

  it('marca as séries certas, sem contar drop-set nem aquecimento', () => {
    const base: SessionSet[] = [{ reps: 10, weight: 25, kind: 'warmup', done: false }, ...sets(3), { reps: 8, weight: 40, kind: 'work', technique: 'drop', done: false }];
    const marked = (p: Parameters<typeof markFailures>[1]) => markFailures(base, p).map(x => !!x.amrap);
    expect(marked(true)).toEqual([false, false, false, true, false]);
    expect(marked('all')).toEqual([false, true, true, true, false]);
    expect(marked([1, 3])).toEqual([false, true, false, true, false]);
    expect(markFailures(base, undefined)).toBe(base);
  });

  it('o texto e o que o plano guarda', () => {
    expect(failureText(true, 3)).toBe('última até a falha');
    expect(failureText('all', 3)).toBe('todas até a falha');
    expect(failureText([1, 3], 4)).toBe('séries 1 e 3 até a falha');
    expect(failureText([2], 4)).toBe('série 2 até a falha');
    expect(failureText([1, 2, 3], 4)).toBe('séries 1, 2 e 3 até a falha');
    expect(normalizeFailure([3], 3)).toBe(true);
    expect(normalizeFailure([1, 2, 3], 3)).toBe('all');
    expect(normalizeFailure([9], 3)).toBeUndefined();
    expect(failurePositions([3, 1, 1, 7], 4)).toEqual([1, 3]);
    expect(summary(planExercise('a', 'Supino', { sets: 4, reps: 10, weight: 0, toFailure: [1, 3] }), 90)).toBe('4 × 10 · séries 1 e 3 até a falha');
  });

  it('o arquivo do plano leva a escolha, o back-off e o segurar cada repetição', () => {
    const plan = samplePlan(() => [planExercise('a', 'Supino Reto', { sets: 4, toFailure: [2, 4], backoff: { percent: 80, reps: 12 }, repHold: 4 })]);
    let n = 0;
    const r = readPlanFile(JSON.stringify(exportPlan(plan, false)), '2026-12-14', p => `${p}-${n++}`);
    expect('plan' in r).toBe(true);
    const ex = 'plan' in r ? r.plan.days.SEG.exercises[0]! : null;
    expect(ex).toMatchObject({ toFailure: [2, 4], backoff: { percent: 80, reps: 12 }, repHold: 4 });
    // valores fora do lugar são acertados
    const bad = JSON.parse(JSON.stringify(exportPlan(plan, false)));
    bad.plan.days.SEG.exercises[0] = { ...bad.plan.days.SEG.exercises[0], toFailure: [9, 'x'], backoff: { percent: 20 }, repHold: 99 };
    const r2 = readPlanFile(JSON.stringify(bad), '2026-12-14', p => `${p}-${n++}`);
    const ex2 = 'plan' in r2 ? r2.plan.days.SEG.exercises[0]! : null;
    expect(ex2?.toFailure).toBeUndefined();
    expect(ex2?.backoff).toEqual({ percent: 50 });
    expect(ex2?.repHold).toBe(30);
  });
});

describe('Y42: segurar cada repetição', () => {
  it('o guia alterna prepare (2 s) e segure, repetição por repetição', () => {
    expect(repHoldPhase(0, 3, 5)).toEqual({ rep: 1, phase: 'prepare', left: 2 });
    expect(repHoldPhase(2, 3, 5)).toEqual({ rep: 1, phase: 'hold', left: 5 });
    expect(repHoldPhase(6.5, 3, 5)).toEqual({ rep: 1, phase: 'hold', left: 1 });
    expect(repHoldPhase(7, 3, 5)).toEqual({ rep: 2, phase: 'prepare', left: 2 });
    expect(repHoldPhase(21, 3, 5)).toEqual({ rep: 3, phase: 'done', left: 0 });
  });

  it('o treino abre com o segurar do plano, e a linha mostra', () => {
    const ex = planExercise('a', 'Elevação Pélvica', { sets: 3, reps: 10, weight: 0, repHold: 5 });
    const s = startSession(sampleData({ plans: { p1: samplePlan(() => [ex]) } }), 'p1', 'QUA', now, 's1')!;
    expect(s.exercises[0]!.repHold).toBe(5);
    expect(summary(ex, 90)).toBe('3 × 10 · segurar 5 s');
    expect(prescription(ex)).toBe('3 × 10 · segurar 5 s');
  });
});

describe('Y39: faixa do 1RM estimado', () => {
  it('de quanto a quanto vão as fórmulas; uma série de 1 não tem faixa', () => {
    expect(e1rmRange(100, 5)).toEqual({ low: 112.5, high: 119 });
    expect(e1rmRange(100, 1)).toBeNull();
    expect(e1rmRange(100, 13)).toBeNull();
  });
});
