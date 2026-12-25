// Defeitos achados ao passar para o Kotlin os textos da IA, o treino digitado, o relógio e o protocolo (KT15.5).
import { expect, test } from 'vitest';
import { parseAiPlan } from './ai-plan';
import { reviewChanges } from './ai-review';
import type { AppData, Plan, Workout } from './model';
import { ageFrom } from './profile-view';
import { doctorSummary } from './protocol';
import { parseTypedLine } from './typed-workout';
import { hcSignature, hcWorkout, hcWritePlan } from './watch';
import { describeEntry } from './workouts';

test('revisão: o motivo de cada exercício aparece mesmo com o dia repetido na resposta', () => {
  const empty = { name: '', focus: '', optional: false, exercises: [] };
  const plan = { id: 'p', days: Object.fromEntries(['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'].map(k => [k, empty])) } as unknown as Plan;
  const ai = parseAiPlan('[PLANO]\nDIA|SEG|A|\nEX|Supino|forca|3|10|||um\nDIA|SEG|B|\nEX|Remada|forca|3|10|||dois\n[FIM]')!;
  let n = 0;
  expect(reviewChanges(plan, ai, { makeId: () => `${++n}`, isCardioName: () => false }).changes.map(c => c.reason)).toEqual(['um', 'dois']);
});

test('treino digitado: a faixa de repetições é perguntada, não adivinhada', () => {
  const pool = { names: ['Supino Reto'] };
  expect(parseTypedLine('Supino reto 3x8-12 60', pool)).toMatchObject({ typed: 'Supino reto', problem: 'Diga as repetições de cada série (ex.: 3x12-10-8).' });
  expect(parseTypedLine('Supino reto 3x12-10-8 60', pool)!.entry!.sets.map(s => s.reps)).toEqual([12, 10, 8]);
});

test('distância com vírgula', () => {
  expect(describeEntry({ key: 'esteira', name: 'Esteira', mode: 'cardio', sets: [], cardio: { minutes: 25, km: 3.25 } })).toBe('25min · 3,25km');
});

test('Health Connect: o treino que ficou sem exercícios sai de lá', () => {
  const now = new Date('2026-10-15T12:00:00Z');
  const w: Workout = { id: 'a', date: '2026-10-14', source: 'app', startedAt: '2026-10-14T20:00:00.000Z', endedAt: '2026-10-14T21:00:00.000Z', entries: [{ key: 'x', name: 'X', mode: 'reps', sets: [] }] };
  const written = { a: hcSignature(hcWorkout(w)!) };
  expect(hcWritePlan([w], written, now).remove).toEqual([]);
  expect(hcWritePlan([{ ...w, entries: [] }], written, now)).toEqual({ write: [], remove: ['a'], keep: {} });
});

test('resumo para a consulta: as doses de um protocolo apagado continuam nele', () => {
  const doses = { d: { id: 'd', date: '2026-10-10', at: '2026-10-10T12:00:00.000Z', name: 'Vitamina D', dose: 1, unit: 'comprimido', route: 'oral', protocolId: 'apagado', itemId: 'i' } } as unknown as AppData['doses'];
  expect(doctorSummary({ doses } as AppData, '2026-10-15')).toContain('Vitamina D 1 comprimido');
});

test('treino digitado: um número absurdo de séries é recusado na hora, sem travar', () => {
  expect(parseTypedLine('Supino reto 99999999999x10', { names: ['Supino Reto'] })!.problem).toBe('Algum número está fora do normal.');
});

test('perfil: data de nascimento que não existe não vira idade', () => {
  expect(ageFrom('1990-02-30', new Date('2026-10-15T12:00:00'))).toBeNull();
  expect(ageFrom('1990-10-15', new Date('2026-10-15T12:00:00'))).toBe(36);
});
