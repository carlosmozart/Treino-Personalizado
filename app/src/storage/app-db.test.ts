import { afterEach, expect, test, vi } from 'vitest';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { finishSession, loadAppData, loadSession, openAppDb, saveAppData, saveSession, SessionConflictError } from './app-db';
import { finishWorkout } from '../domain/actions';
import { completeExercise, startSession } from '../domain/session';
import { sampleData } from '../domain/testing';

const NOW = new Date(2026, 9, 5, 10, 0);

async function setup() {
  const db = await openAppDb(new IDBFactory());
  const data = sampleData();
  const session = completeExercise(startSession(data, 'p1', 'SEG', NOW, 's1')!, 0);
  await saveAppData(db, data);
  await saveSession(db, session);
  const done = finishWorkout(data, session, new Date(NOW.getTime() + 40 * 60000));
  if (done.kind !== 'saved') throw new Error('o treino de teste deveria ter séries');
  return { db, done: done.data };
}

afterEach(() => { vi.restoreAllMocks(); });

test('a conclusão grava o histórico e apaga o rascunho juntos', async () => {
  const { db, done } = await setup();
  await finishSession(db, done, 's1');
  expect((await loadAppData(db))!.workouts.map(w => w.id)).toEqual(['s1']);
  expect(await loadSession(db)).toBeUndefined();
});

test('uma falha depois de escrever o histórico desfaz tudo: nem treino pela metade, nem rascunho perdido', async () => {
  const { db, done } = await setup();
  vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(() => { throw new Error('caiu no meio'); });
  await expect(finishSession(db, done, 's1')).rejects.toThrow('caiu no meio');
  expect((await loadAppData(db))!.workouts).toEqual([]);
  expect((await loadSession(db))?.id).toBe('s1');
});

test('a conclusão recusa apagar o rascunho de outro treino', async () => {
  const { db, done } = await setup();
  await expect(finishSession(db, done, 'antigo')).rejects.toBeInstanceOf(SessionConflictError);
  expect((await loadAppData(db))!.workouts).toEqual([]);
  expect((await loadSession(db))?.id).toBe('s1');
});

test('repetir a conclusão já gravada mantém um treino só', async () => {
  const { db, done } = await setup();
  await finishSession(db, done, 's1');
  await finishSession(db, done, 's1');
  expect((await loadAppData(db))!.workouts).toHaveLength(1);
});
