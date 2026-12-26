import { expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { createAppStore } from './app-store';
import { idbRepository, type Repository } from '../storage/repository';
import { loadOrMigrate } from '../storage/startup';
import { loadAppData, openAppDb, saveAppData } from '../storage/app-db';
import { addWater } from '../domain/actions';
import { restoreBackup } from '../domain/profile-view';
import { completeExercise } from '../domain/session';
import { sampleData } from '../domain/testing';

const MONDAY = new Date(2026, 9, 5, 10, 0);

async function setup(idb = new IDBFactory()) {
  const db = await openAppDb(idb);
  await saveAppData(db, sampleData());
  db.close();
  let id = 0;
  let clock = MONDAY;
  const deps = { load: () => loadOrMigrate({ storage: null, idb }), repo: idbRepository(idb), now: () => clock, makeId: () => `s${++id}`, saveDelay: 0 };
  const store = createAppStore(deps);
  await store.getState().init();
  return { store, idb, deps, setClock: (d: Date) => { clock = d; } };
}

async function savedData(idb: IDBFactory) {
  const db = await openAppDb(idb);
  try { return await loadAppData(db); } finally { db.close(); }
}

test('abre os dados salvos e grava as ações', async () => {
  const { store, idb } = await setup();
  expect(store.getState()).toMatchObject({ status: 'ready', startup: { kind: 'existing' }, session: null });
  store.getState().run((data, now) => addWater(data, 500, now));
  expect(store.getState().data!.water['2026-10-05']).toBe(500);
  await store.getState().flush();
  expect((await savedData(idb))!.water['2026-10-05']).toBe(500);
});

test('treino em andamento sobrevive a fechar o app e finalizar grava treino e recompensas', async () => {
  const first = await setup();
  expect(first.store.getState().startWorkout('p1', 'SEG')).toBe(true);
  first.store.getState().updateSession(s => completeExercise(completeExercise(s, 0), 1));
  await first.store.getState().flush();

  // "reabre o app" com o mesmo banco
  const store = createAppStore(first.deps);
  await store.getState().init();
  expect(store.getState().session?.exercises[0]!.sets.every(set => set.done)).toBe(true);

  first.setClock(new Date(MONDAY.getTime() + 45 * 60000));
  expect(await store.getState().finishWorkout()).toBe('saved');
  expect(store.getState().session).toBeNull();
  expect(store.getState().takeEvents().map(e => e.kind)).toEqual(['xp', 'level-up', 'achievement']);
  expect(store.getState().events).toEqual([]);
  await store.getState().flush();
  const saved = await savedData(first.idb);
  expect(saved!.workouts).toHaveLength(1);
  expect(saved!.workouts[0]!.durationMin).toBe(45);
  expect(await first.deps.repo.loadSession()).toBeNull();
});

test('finalizar sem séries marcadas mantém a sessão; descartar apaga', async () => {
  const { store, deps } = await setup();
  store.getState().startWorkout('p1', 'SEG');
  expect(await store.getState().finishWorkout()).toBe('empty');
  expect(store.getState().session).not.toBeNull();
  store.getState().discardWorkout();
  await store.getState().flush();
  expect(await deps.repo.loadSession()).toBeNull();
  expect(await store.getState().finishWorkout()).toBe('no-session');
});

test('falha ao abrir vira estado de erro; falha ao gravar fica visível', async () => {
  const broken = createAppStore({ load: () => Promise.reject(new Error('Versão de dados desconhecida: 9')), repo: idbRepository(new IDBFactory()) });
  await broken.getState().init();
  expect(broken.getState()).toMatchObject({ status: 'error', error: 'Versão de dados desconhecida: 9' });

  const { store, deps } = await setup();
  deps.repo.saveData = () => Promise.reject(new Error('QuotaExceededError'));
  const failing = createAppStore(deps);
  await failing.getState().init();
  failing.getState().run((data, now) => addWater(data, 500, now));
  await failing.getState().flush();
  expect(failing.getState().saveError).toBe('QuotaExceededError');
  expect(store.getState().saveError).toBeNull();
});

/** Um treino aberto com tudo marcado e o rascunho já gravado, 45 minutos depois. */
async function readyToFinish() {
  const ctx = await setup();
  const { store } = ctx;
  store.getState().startWorkout('p1', 'SEG');
  store.getState().updateSession(s => completeExercise(completeExercise(s, 0), 1));
  await store.getState().flush();
  ctx.setClock(new Date(MONDAY.getTime() + 45 * 60000));
  return { ...ctx, id: store.getState().session!.id };
}

/** Segura a conclusão no banco até `release`; `fail` a derruba. */
function holdFinish(repo: Repository) {
  const real = repo.finishSession;
  let release!: () => void, fail!: (e: Error) => void, reached!: () => void;
  const gate = new Promise<void>((yes, no) => { release = yes; fail = no; });
  gate.catch(() => undefined);
  const started = new Promise<void>(yes => { reached = yes; });
  const calls: string[] = [];
  repo.finishSession = async (data, id) => { calls.push(id); reached(); await gate; await real(data, id); };
  return { release, fail, started, calls, restore: () => { repo.finishSession = real; } };
}

test('concluir só responde "salvo" e publica o treino depois da confirmação do banco', async () => {
  const { store, idb, deps, id } = await readyToFinish();
  const held = holdFinish(deps.repo);
  const finishing = store.getState().finishWorkout();
  await held.started;
  expect(store.getState()).toMatchObject({ finishing: id, session: { id }, events: [] });
  expect(store.getState().data!.workouts).toHaveLength(0);
  held.release();
  expect(await finishing).toBe('saved');
  expect(store.getState()).toMatchObject({ finishing: null, session: null });
  // sem flush: já estava tudo gravado
  expect((await savedData(idb))!.workouts.map(w => w.id)).toEqual([id]);
  expect(await deps.repo.loadSession()).toBeNull();
});

test('concluir com a gravação falhando mantém o treino aberto e deixa tentar de novo', async () => {
  const { store, idb, deps, id } = await readyToFinish();
  const held = holdFinish(deps.repo);
  held.fail(new Error('QuotaExceededError'));
  expect(await store.getState().finishWorkout()).toBe('failed');
  expect(store.getState()).toMatchObject({ finishing: null, finishError: 'QuotaExceededError', session: { id }, events: [] });
  expect(store.getState().data!.workouts).toHaveLength(0);

  // fechar o app agora: nada no histórico, o rascunho continua lá
  expect((await savedData(idb))!.workouts).toHaveLength(0);
  expect((await deps.repo.loadSession())?.id).toBe(id);

  held.restore();
  expect(await store.getState().finishWorkout()).toBe('saved');
  expect(store.getState().finishError).toBeNull();
  expect((await savedData(idb))!.workouts.map(w => w.id)).toEqual([id]);
  expect(store.getState().takeEvents().filter(e => e.kind === 'xp')).toHaveLength(1);
});

test('sem conseguir gravar o último rascunho, a conclusão nem começa', async () => {
  const { store, deps, id } = await readyToFinish();
  const held = holdFinish(deps.repo);
  const saveSession = deps.repo.saveSession;
  deps.repo.saveSession = () => Promise.reject(new Error('sem espaço'));
  store.getState().updateSession(s => ({ ...s }));
  expect(await store.getState().finishWorkout()).toBe('failed');
  expect(held.calls).toEqual([]);
  expect(store.getState().session?.id).toBe(id);
  deps.repo.saveSession = saveSession;
  held.release();
  expect(await store.getState().finishWorkout()).toBe('saved');
});

test('toque duplo ou conclusão automática junto com a manual geram um treino só', async () => {
  const { store, idb, deps, id } = await readyToFinish();
  const held = holdFinish(deps.repo);
  const first = store.getState().finishWorkout();
  expect(await store.getState().finishWorkout(undefined, true)).toBe('busy');
  await held.started;
  // enquanto salva, o treino não pode ser descartado nem trocado por outro
  store.getState().discardWorkout();
  expect(store.getState().startWorkout('p1', 'SEG')).toBe(false);
  held.release();
  expect(await first).toBe('saved');
  expect(held.calls).toEqual([id]);
  await store.getState().flush();
  expect((await savedData(idb))!.workouts).toHaveLength(1);
});

test('o que muda enquanto o treino é salvo não se perde nem apaga o treino', async () => {
  const { store, idb, deps, id } = await readyToFinish();
  const held = holdFinish(deps.repo);
  const finishing = store.getState().finishWorkout();
  await held.started;
  store.getState().run((data, now) => addWater(data, 500, now));
  store.getState().updateSession(s => ({ ...s, exercises: s.exercises.map((ex, i) => (i ? ex : { ...ex, sets: ex.sets.map(x => ({ ...x, reps: 7 })) })) }));
  void store.getState().flush();
  held.release();
  expect(await finishing).toBe('saved');
  expect((await savedData(idb))!.workouts[0]!.entries[0]!.sets[0]!.reps).toBe(7);
  await store.getState().flush();
  const saved = (await savedData(idb))!;
  expect(saved.water['2026-10-05']).toBe(500);
  expect(saved.workouts.map(w => w.id)).toEqual([id]);
  expect(saved.workouts[0]!.entries[0]!.sets.every(s => s.reps === 7)).toBe(true);
  expect(store.getState().data).toEqual(saved);
  // o rascunho mexido durante a gravação não volta
  expect(await deps.repo.loadSession()).toBeNull();
});

test('outro treino gravado por outra janela não é apagado', async () => {
  const { store, idb, deps } = await readyToFinish();
  await deps.repo.saveSession({ ...store.getState().session!, id: 'outra-janela' });
  expect(await store.getState().finishWorkout()).toBe('conflict');
  expect((await savedData(idb))!.workouts).toHaveLength(0);
  expect((await deps.repo.loadSession())?.id).toBe('outra-janela');
  expect(store.getState().session).not.toBeNull();
});

test('depois de uma falha ao abrir, tentar de novo abre os dados', async () => {
  const { deps } = await setup();
  let tries = 0;
  const store = createAppStore({ ...deps, load: () => { if (++tries === 1) throw new Error('banco ocupado'); return deps.load(); } });
  await store.getState().init();
  expect(store.getState()).toMatchObject({ status: 'error', error: 'banco ocupado' });
  await store.getState().init();
  expect(store.getState()).toMatchObject({ status: 'ready', error: null });
});

test('restaurar troca os dados de uma vez, mantém o treino aberto e dá para voltar', async () => {
  const { store, idb, deps, id } = await readyToFinish();
  store.getState().run((data, now) => addWater(data, 500, now));
  const before = store.getState().data!;
  const file = sampleData();
  file.profile = { ...file.profile, name: 'Do arquivo' };

  // falha no meio: tudo como estava, na tela e no aparelho
  const real = deps.repo.replaceData;
  deps.repo.replaceData = () => Promise.reject(new Error('sem espaço'));
  expect(await store.getState().restore((cur, now) => restoreBackup(cur, file, now))).toBe('sem espaço');
  await store.getState().flush();
  expect(store.getState().data).toBe(before);
  expect((await savedData(idb))!.water['2026-10-05']).toBe(500);
  expect(await deps.repo.loadPrevious()).toBeNull();

  deps.repo.replaceData = real;
  expect(await store.getState().restore((cur, now) => restoreBackup(cur, file, now))).toBeNull();
  expect((await savedData(idb))!.profile.name).toBe('Do arquivo');
  expect((await savedData(idb))!.water).toEqual({});
  expect(store.getState().session?.id).toBe(id);
  expect((await deps.repo.loadSession())?.id).toBe(id);

  // a volta sobrevive a reabrir o app e devolve exatamente o que havia
  const again = createAppStore(deps);
  await again.getState().init();
  expect((await deps.repo.loadPrevious())?.data).toEqual(before);
  expect(await again.getState().undoRestore()).toBeNull();
  expect((await savedData(idb))!).toEqual(before);
  await deps.repo.dropPrevious();
  expect(await deps.repo.loadPrevious()).toBeNull();
});

test('o flush de uma edição pendente não substitui o rascunho de outra janela', async () => {
  const { store, deps } = await readyToFinish();
  await deps.repo.saveSession({ ...store.getState().session!, id: 'outra' });
  store.getState().updateSession(s => ({ ...s }));
  expect(await store.getState().finishWorkout()).toBe('conflict');
  expect((await deps.repo.loadSession())?.id).toBe('outra');
  store.getState().discardWorkout();
  await store.getState().flush();
  expect((await deps.repo.loadSession())?.id).toBe('outra');
});
