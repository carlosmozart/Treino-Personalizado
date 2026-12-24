// O que um treino não pode perder ao trocar, reabrir, repetir ou copiar (achados ao passar as regras para Kotlin, KT15.3).
import { expect, test } from 'vitest';
import { addExerciseToSession, completeExercise, duplicateSet, joinDay, reopenSession, repeatSession, sessionToWorkout, setSetEffort, startSession, swapExercise, toggleSet, updateCardio, type ActiveSession } from './session';
import { planExercise, sampleData, samplePlan } from './testing';

const NOW = new Date('2026-10-15T13:00:00.000Z'), END = new Date('2026-10-15T14:00:00.000Z');
const plan = samplePlan(day => (day === 'SEG'
  ? [planExercise('a', 'Supino Reto (Barra)'), planExercise('b', 'Esteira', { mode: 'cardio' })]
  : [planExercise('a', 'Rosca Direta (Barra)', { superset: 'x', supersetRest: 20 }), planExercise('c', 'Tríceps Francês', { superset: 'x' })]));
const data = sampleData({ plans: { p1: plan } });
const start = () => startSession(data, 'p1', 'SEG', NOW, 's')!;
const doAll = (s: ActiveSession) => s.exercises.reduce((x, _e, i) => completeExercise(x, i, true, NOW), s);

test('trocar um exercício juntado de outro dia mantém de onde ele veio, na ida e na volta', () => {
  const joined = joinDay(start(), data, 'TER'), i = joined.exercises.findIndex(e => e.fromDay === 'TER');
  const swapped = swapExercise(joined, data, i, 'Rosca Martelo');
  expect(swapped.exercises[i]).toMatchObject({ name: 'Rosca Martelo', fromDay: 'TER', slotId: 'a', supersetRest: 20 });
  expect(sessionToWorkout(doAll(swapped), END)!.entries[i]).toMatchObject({ slot: 'a', slotDay: 'TER' });
  const back = swapExercise(swapped, data, i, 'Rosca Direta (Barra)');
  expect(back.exercises[i]).toEqual(joined.exercises[i]);
});

test('reabrir um treino devolve o que estava salvo: nível do cardio, hora das séries e exercício acrescentado', () => {
  const s = addExerciseToSession(updateCardio(start(), 1, { minutes: 25, km: 4, level: 8 }), data, 'Face Pull');
  const saved = sessionToWorkout(doAll(s), END)!;
  expect(sessionToWorkout(reopenSession(data, saved, END)!, END)!.entries).toEqual(saved.entries);
});

test('repetir um treino abre o cardio no mesmo nível', () => {
  const saved = sessionToWorkout(doAll(updateCardio(start(), 1, { level: 8 })), END)!;
  expect(repeatSession(data, saved, END, 'r')!.exercises[1]!.cardio).toMatchObject({ level: 8, done: false });
});

test('a cópia de uma série feita não leva o esforço nem a hora da original', () => {
  const s = setSetEffort(toggleSet(start(), 0, 0, NOW), 0, 0, 10);
  expect(duplicateSet(s, 0, 0).exercises[0]!.sets[1]).toEqual({ reps: 10, weight: 20, kind: 'work', done: false });
});
