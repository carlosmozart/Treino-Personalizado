// KT11: a mesma sequência pelos dois adaptadores. A store não sabe em qual está gravando; no fim, os dados
// relidos têm de ser iguais. O que passou pela ponte fica em fixtures/room-sequence.json, que o teste do Kotlin
// (SequenceTest) repete no Room de verdade. Mudou de propósito? `npx vitest run room-repository -u`.
import { expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { addWater, deleteWorkout, logWeight } from '../domain/actions';
import type { AppData } from '../domain/model';
import { mergeBackup, restoreBackup } from '../domain/profile-view';
import { completeExercise } from '../domain/session';
import { sampleData, workout } from '../domain/testing';
import { createAppStore } from '../store/app-store';
import { loadAppData, openAppDb, saveAppData } from './app-db';
import { diffData } from './records';
import { idbRepository, type Repository } from './repository';
import { roomRepository, type HistoryCursor, type NativeData } from './room-repository';
import { richData } from './testing-data';
import { memoryNative, type Step } from './testing-native';

const START = new Date('2026-10-12T13:00:00.000Z');
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const noKeys = { loadAutoBackupKey: async () => null, saveAutoBackupKey: async () => undefined };

interface Side { repo: Repository; load(): Promise<AppData>; reopen(): Side }

async function indexedDbSide(data: AppData): Promise<Side> {
  const idb = new IDBFactory();
  const open = async <T>(work: (db: IDBDatabase) => Promise<T>) => { const db = await openAppDb(idb); try { return await work(db); } finally { db.close(); } };
  await open(db => saveAppData(db, data));
  const side = (): Side => ({ repo: idbRepository(idb), load: async () => (await open(loadAppData))!, reopen: side });
  return side();
}

async function roomSide(data: AppData, steps: Step[] = []): Promise<Side & ReturnType<typeof memoryNative>> {
  const memory = memoryNative(steps);
  let id = 0;
  const makeId = () => `tentativa-${String(++id).padStart(4, '0')}`;
  const repo = () => roomRepository(memory.native, noKeys, makeId, 20);
  await repo().saveData(data);
  const side = (): Side => { const r = repo(); return { repo: r, load: async () => (await r.load())!, reopen: side }; };
  return { ...side(), ...memory };
}

/** Uma vida curta do app: registros, treino, correção, exclusão, restauração e volta. */
async function live(side: Side) {
  let clock = START, id = 0;
  const later = (minutes: number) => { clock = new Date(clock.getTime() + minutes * 60_000); };
  const open = async (s: Side) => {
    const store = createAppStore({ load: async () => ({ kind: 'existing', data: await s.load() }), repo: s.repo, now: () => clock, makeId: () => `s${++id}`, saveDelay: 0 });
    await store.getState().init();
    await store.getState().flush();
    return store;
  };
  const seen: unknown[] = [];
  const note = (store: Awaited<ReturnType<typeof open>>) => seen.push(plain([store.getState().data, store.getState().session, store.getState().takeEvents()]));

  let store = await open(side);
  store.getState().run((d, t) => addWater(d, 500, t));
  await store.getState().flush();
  store.getState().run((d, t) => logWeight(d, 79.4, '2026-10-12', t));
  await store.getState().flush();
  expect(store.getState().startWorkout('p1', 'SEG')).toBe(true);
  store.getState().updateSession(s => completeExercise(completeExercise(s, 0), 2));
  await store.getState().flush();
  note(store);

  // fecha e abre no meio do treino
  later(30);
  store = await open(side = side.reopen());
  expect(store.getState().session).not.toBeNull();
  store.getState().updateSession(s => completeExercise(s, 3));
  later(15);
  expect(await store.getState().finishWorkout()).toBe('saved');
  await store.getState().flush();
  note(store);

  // corrige um treino antigo, apaga outro e o plano de onde ele veio
  store.getState().run(d => ({ data: { ...d, workouts: d.workouts.map(w => (w.id === 'w-cheio' ? { ...w, durationMin: 50, entries: w.entries.slice(1) } : w)) }, events: [] }));
  await store.getState().flush();
  store.getState().run((d, t) => deleteWorkout(d, 'w-antigo', t));
  store.getState().run(d => ({ data: { ...d, plans: { p1: d.plans.p1! } }, events: [] }));
  await store.getState().flush();
  // um treino antigo entra no meio, e um muda de lugar
  store.getState().run(d => ({ data: { ...d, workouts: [workout('2026-10-02', 'Puxada', [[10, 50]], 'w-meio'), ...[...d.workouts].reverse()] }, events: [] }));
  await store.getState().flush();
  note(store);

  // junta um backup, substitui por outro e volta
  later(5);
  expect(await store.getState().restore(d => mergeBackup(d, richData()))).toBeNull();
  note(store);
  const other = sampleData({ workouts: Array.from({ length: 260 }, (_, i) => workout(`2025-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, 'Supino', [[8, 40 + i / 4]], `velho-${String(i).padStart(3, '0')}`)) });
  store.getState().run((d, t) => addWater(d, 300, t));
  expect(await store.getState().restore((d, t) => restoreBackup(d, other, t))).toBeNull();
  note(store);
  expect(plain((await side.repo.loadPrevious())!.data.plans)).toHaveProperty('p1');
  expect(await store.getState().undoRestore()).toBeNull();
  note(store);
  await side.repo.dropPrevious();
  expect(await side.repo.loadPrevious()).toBeNull();

  // o rascunho de outra janela não é apagado por esta
  expect(store.getState().startWorkout('p1', 'SEG')).toBe(true);
  store.getState().updateSession(s => completeExercise(s, 0));
  await store.getState().flush();
  const elsewhere = side.reopen();
  await elsewhere.load();
  await elsewhere.repo.saveSession({ ...store.getState().session!, id: 'outra-janela' });
  seen.push(await store.getState().finishWorkout() === 'saved', plain(await elsewhere.repo.loadSession()));
  seen.push(plain(await side.reopen().load()));
  return seen;
}

/** Todas as páginas de uma consulta. */
async function everything<T>(ask: (before: HistoryCursor | null) => Promise<{ items: T[]; next: HistoryCursor | null }>): Promise<T[]> {
  const out: T[] = [];
  let before: HistoryCursor | null = null;
  do { const page: { items: T[]; next: HistoryCursor | null } = await ask(before); out.push(...page.items); before = page.next; } while (before);
  return out;
}

test('IndexedDB e Room dão o mesmo resultado em toda a sequência', async () => {
  const steps: Step[] = [];
  const room = await roomSide(richData(), steps);
  const [a, b] = [await live(await indexedDbSide(richData())), await live(room)];
  expect(b).toEqual(a);
  // consultas do histórico, com páginas pequenas
  const summaries = await everything(before => room.native.workouts({ before, limit: 2 }));
  const data = (await room.load());
  expect(summaries.map(w => w.id).sort()).toEqual(data.workouts.map(w => w.id).sort());
  expect(summaries.map(w => `${w.date} ${w.startedAt ?? ''} ${w.id}`)).toEqual(summaries.map(w => `${w.date} ${w.startedAt ?? ''} ${w.id}`).sort().reverse());
  const bench = await everything(before => room.native.exercise({ key: 'supino reto', before, limit: 1 }));
  expect(bench).toHaveLength(data.workouts.flatMap(w => w.entries).filter(e => e.key === 'supino reto').length);
  await room.native.find('tentativa-0001');
  await room.native.find('nunca-existiu');
  await expect(`[\n${steps.map(s => JSON.stringify(s)).join(',\n')}\n]\n`).toMatchFileSnapshot('./fixtures/room-sequence.json');
}, 30_000);

async function opened(steps: Step[] = []) {
  const side = await roomSide(richData(), steps);
  const data = await side.load();
  return { ...side, data, wet: (ml: number) => addWater(data, ml, START).data };
}

test('um toque manda só o que mudou, e nada quando nada mudou', async () => {
  const steps: Step[] = [];
  const { repo, wet, data } = await opened(steps);
  steps.length = 0;
  await repo.saveData(data);
  expect(steps).toEqual([]);
  await repo.saveData(wet(200));
  expect(steps).toHaveLength(1);
  expect(JSON.stringify(steps[0]).length).toBeLessThan(1500);
});

test('resposta perdida não grava duas vezes nem trava as próximas', async () => {
  const { repo, faults, wet, load, world, native } = await opened();
  const at = world().revision;
  faults.push('lost');
  await repo.saveData(wet(200));
  expect(world().revision).toBe(at + 1);
  // a ponte cai de vez depois de gravar: não dá para saber; o próximo pedido pergunta antes
  const find = native.find;
  faults.push('lost');
  native.find = () => Promise.reject(new Error('ponte caiu'));
  await expect(repo.saveData(wet(300))).rejects.toThrow('não confirmou');
  native.find = find;
  await repo.saveData(wet(400));
  expect(world().revision).toBe(at + 3);
  expect(diffData(wet(400), await load())).toEqual([]);
  // perdido antes de chegar: manda de novo, com o mesmo id
  faults.push('dropped');
  await repo.saveData(wet(500));
  expect(world().revision).toBe(at + 4);
});

/** O que uma tela em Kotlin faz: muda um ajuste e o carimbo dele, direto no banco. */
async function themeElsewhere({ native, world }: Pick<ReturnType<typeof memoryNative>, 'native' | 'world'>, theme: string) {
  const settings = world().tables.get('settings')![0]![1] as object;
  const result = await native.send({ name: 'data.apply', version: 1, attemptId: `kotlin-${theme}-${world().revision}`, expectedRevision: world().revision, input: { changes: [
    { c: 'settings', id: '', v: { ...settings, theme } }, { c: 'sync.changed', id: 'settings', v: `2026-10-12T14:00:0${world().revision % 10}.000Z` }
  ] } });
  expect(result.ok).toBe(true);
}

test('nunca grava por cima do que outra tela mudou: relê e junta', async () => {
  const side = await opened();
  const { repo, wet, load, data } = side;
  await themeElsewhere(side, 'light');
  // a página ainda não viu o tema novo, e continua mandando o antigo junto com a água
  await repo.saveData(wet(100));
  await repo.saveData({ ...wet(100), settings: { ...data.settings, restSeconds: 45 } });
  const saved = await load();
  expect(saved.settings).toMatchObject({ theme: 'light', restSeconds: 45 });
  expect(diffData(wet(100), { ...saved, settings: data.settings, sync: wet(100).sync })).toEqual([]);
  expect(saved.sync.changed).toMatchObject({ settings: expect.stringContaining('14:00') });
});

test('a volta de uma tela em Kotlin: o ajuste dela aparece e o que estava pendente aqui não se perde', async () => {
  const side = await roomSide(richData());
  const store = createAppStore({ load: async () => ({ kind: 'existing', data: await side.load() }), repo: side.repo, now: () => START, makeId: () => 's1', saveDelay: 60_000 });
  await store.getState().init();
  await store.getState().flush();
  store.getState().startWorkout('p1', 'SEG');
  await store.getState().flush();
  const revision = side.world().revision;
  expect(await side.repo.refresh!(), 'sem novidade, a página nem é avisada').toBeNull();
  await store.getState().adopt();
  expect(side.world().revision, 'sem novidade, nada é gravado').toBe(revision);

  await themeElsewhere(side, 'dark');
  store.getState().run((d, t) => addWater(d, 250, t));
  store.getState().updateSession(s => completeExercise(s, 0));
  await store.getState().adopt();
  const { data, session } = store.getState();
  expect(data!.settings.theme).toBe('dark');
  expect(session!.id).toBe('s1');
  await store.getState().flush();
  expect(store.getState().saveError).toBeNull();
  expect(plain(await side.reopen().load())).toEqual(plain(data));
  expect(side.world().draft).toEqual(plain(session));

  // e concluir o treino sem ter voltado ainda também não desfaz o ajuste
  await themeElsewhere(side, 'light');
  expect(await store.getState().finishWorkout()).toBe('saved');
  expect((await side.reopen().load()).settings.theme).toBe('light');
  await store.getState().adopt();
  expect(store.getState().data!.settings.theme).toBe('light');
  expect(store.getState().data!.workouts.some(w => w.id === 's1')).toBe(true);
});

test('quando os dados não param de mudar, a gravação falha com aviso e não passa por cima', async () => {
  const side = await opened();
  const send = side.native.send;
  let n = 0;
  side.native.send = async r => { if (r.attemptId.startsWith('tentativa')) { side.native.send = send; await themeElsewhere(side, n++ % 2 ? 'dark' : 'light'); side.native.send = busy; } return send(r); };
  const busy = side.native.send;
  await expect(side.repo.saveData(side.wet(100))).rejects.toThrow('outra tela');
  side.native.send = send;
  await side.repo.saveData(side.wet(100));
  expect((await side.load()).settings.theme).toBe('dark');
});

test('falta de espaço vira mensagem, e o treino continua aberto', async () => {
  const side = await roomSide(richData());
  const store = createAppStore({ load: async () => ({ kind: 'existing', data: await side.load() }), repo: side.repo, now: () => START, makeId: () => 's1', saveDelay: 0 });
  await store.getState().init();
  await store.getState().flush();
  store.getState().startWorkout('p1', 'SEG');
  store.getState().updateSession(s => completeExercise(s, 0));
  await store.getState().flush();
  side.faults.push({ ok: false, attemptId: '', code: 'NO_SPACE', revision: 0 });
  expect(await store.getState().finishWorkout()).toBe('failed');
  expect(store.getState()).toMatchObject({ finishError: 'O aparelho está sem espaço para gravar.', session: { id: 's1' } });
  expect(await store.getState().finishWorkout()).toBe('saved');
});

test('leitura que muda no meio recomeça; se não para de mudar, falha', async () => {
  const { native } = await opened();
  const page = native.page;
  let n = 0;
  const moving = (times: number): NativeData => ({ ...native, page: async o => { const p = await page(o); return o.cursor && n++ < times ? { ...p, revision: p.revision + 1 } : p; } });
  expect((await roomRepository(moving(1), noKeys, undefined, 20).load())!.workouts).toHaveLength(4);
  n = 0;
  await expect(roomRepository(moving(99), noKeys, undefined, 20).load()).rejects.toThrow('não pararam');
});

test.each(['concluir', 'restaurar'])('confirmação tardia ao %s impede que o estado antigo reverta a gravação', async action => {
  const side = await roomSide(sampleData());
  const { repo, native, faults } = side;
  const before = await side.load();
  const after = sampleData({ workouts: [workout('2026-10-10', 'Supino', [[8, 40]], 'feito')] });
  const find = native.find;
  faults.push('lost');
  native.find = async () => { throw new Error('ponte caiu'); };
  const op = action === 'concluir' ? repo.finishSession(after, 'feito') : repo.replaceData(after, { data: before, at: START.toISOString() });
  await expect(op).rejects.toThrow('não confirmou');
  native.find = find;
  const stale = addWater(before, 500, START).data;
  await expect(repo.saveData(stale)).rejects.toThrow('Reabra');
  await expect(repo.saveData(stale)).rejects.toThrow('Reabra');
  expect((await side.reopen().load()).workouts[0]?.id).toBe('feito');
  const current = await side.load();
  await repo.saveData(addWater(current, 500, START).data);
  expect((await side.reopen().load()).workouts[0]?.id).toBe('feito');
});

test('a store preserva o treino confirmado mesmo após registrar água com a tela desatualizada', async () => {
  const side = await roomSide(sampleData());
  const store = createAppStore({ load: async () => ({ kind: 'existing', data: await side.load() }), repo: side.repo, now: () => START, makeId: () => 'feito' });
  const get = store.getState;
  await get().init();
  get().startWorkout('p1', 'SEG');
  get().updateSession(s => completeExercise(s, 0));
  await get().flush();
  const find = side.native.find;
  side.faults.push('lost');
  side.native.find = async () => { throw new Error('ponte caiu'); };
  expect(await get().finishWorkout()).toBe('failed');
  expect(get().finishUncertain).toBe(true);
  side.native.find = find;
  get().run((data, t) => addWater(data, 500, t));
  await get().flush();
  expect(get().saveConflict).toBe(true);
  const reopened = side.reopen();
  expect((await reopened.load()).workouts.map(w => w.id)).toEqual(['feito']);
  expect(await reopened.repo.loadSession()).toBeNull();
});
