// KT13: a troca de base cortada em cada chamada, a recuperação e o app funcionando depois dela.
import { expect, test, vi } from 'vitest';
import { addWater } from '../domain/actions';
import type { AppData } from '../domain/model';
import { startSession } from '../domain/session-start';
import { sampleData } from '../domain/testing';
import { requestSwitch } from '../platform/native-core';
import { createAppStore } from '../store/app-store';
import { activeBase } from './active-base';
import type { PhotoStorage, StoredPhoto } from './photos';
import type { Rehearsal } from './rehearsal';
import { dataDifferences } from './rehearsal-check';
import type { Repository } from './repository';
import { richData } from './testing-data';
import { memoryCopy } from './testing-native';

const NOW = new Date('2026-10-12T13:00:00.000Z');
const image = (size: number) => new Blob([Uint8Array.from({ length: size }, (_, i) => i * 7)], { type: 'image/jpeg' });
const bytes = async (b: Blob | undefined) => (b ? [...new Uint8Array(await b.arrayBuffer())] : null);
const photo = (id: string): StoredPhoto => ({ id, date: '2026-10-01', pose: 'frente', createdAt: '2026-10-01T10:00:00.000Z', w: 960, h: 1280, thumb: image(300) });

/** O aparelho: o que sobra quando o app fecha. `open()` é cada abertura do app. */
function phone(data: AppData = richData()) {
  const android = memoryCopy(), marks = new Map<string, string>();
  const old = { data, session: startSession(data, 'p1', 'SEG', NOW, 's-aberto') as unknown, writes: 0 };
  const storage = { getItem: (k: string) => marks.get(k) ?? null, setItem: (k: string, v: string) => { marks.set(k, v); }, removeItem: (k: string) => { marks.delete(k); } };
  const idb = {
    saveData: async (d: AppData) => { old.data = d; old.writes++; }, loadSession: async () => old.session, saveSession: async (s: unknown) => { old.session = s; old.writes++; },
    loadAutoBackupKey: async () => null
  } as unknown as Repository;
  const open = () => {
    const results: Rehearsal[] = [];
    let photos: PhotoStorage | null = null;
    const base = activeBase({
      describe: android.describe, storage, onProblem: vi.fn(), bridge: android.bridge, idb, now: () => NOW,
      source: { read: async () => ({ data: old.data, session: old.session, previous: null }), photos: async () => [photo('f1')], full: async () => image(700) },
      openIndexedDb: async () => ({ kind: 'existing', data: old.data }),
      usePhotoStorage: p => { photos = p; }, onSwitch: s => { if (s !== 'running') results.push(s); }
    });
    return { base, results, photos: () => photos! };
  };
  return { android, marks, storage, old, open };
}

test('pedida a troca, a próxima abertura copia, confere e segue no banco novo; o antigo fica como estava', async () => {
  const p = phone(), before = structuredClone(p.old.data);
  const first = p.open();
  await first.base.load();
  expect(first.base.kind).toBe('indexeddb');
  requestSwitch(p.storage);
  const { base, results, photos } = p.open();
  const store = createAppStore({ load: () => base.load(), repo: base.repo, now: () => NOW, saveDelay: 0 });
  await store.getState().init();
  expect(base.kind).toBe('room');
  expect(results).toMatchObject([{ outcome: 'same', photos: 1 }]);
  expect(p.marks.get('treino-troca')).toBeUndefined();
  expect(store.getState().session).toEqual(p.old.session);

  store.getState().run((d, t) => addWater(d, 500, t));
  await store.getState().flush();
  expect(store.getState().saveError).toBeNull();
  expect(p.old).toMatchObject({ data: before, writes: 0 });

  // as fotos vêm do Android, e dá para mexer nelas
  const [f] = await photos().list();
  expect(f).toMatchObject({ id: 'f1', pose: 'frente' });
  expect(await bytes(f!.thumb)).toEqual(await bytes(image(300)));
  expect(await bytes(await photos().full('f1'))).toEqual(await bytes(image(700)));
  await photos().update({ ...f!, pose: 'lado' });
  await photos().put(photo('f2'), image(50));
  await photos().remove('f1');
  expect((await photos().list()).map(x => x.id)).toEqual(['f2']);

  const again = p.open(), got = await again.base.load();
  expect(got.data.water).toEqual(store.getState().data!.water);
  expect(await again.base.verify(got.data)).toEqual([]);
  expect(await again.base.verify({ ...got.data, workouts: [] })).toContain('treinos');
});

test('cortada em qualquer chamada, antes ou depois de o Android fazer: reabrir termina a troca sem perder nada', async () => {
  const whole = phone();
  let total = 0;
  whole.android.hooks.before = () => { total++; };
  requestSwitch(whole.storage);
  await whole.open().base.load();
  expect(total).toBeGreaterThan(40);

  for (let at = 1; at <= total; at++) for (const lost of [false, true]) {
    const p = phone();
    requestSwitch(p.storage);
    let n = 0;
    // o processo morre: esta chamada e as seguintes nunca respondem
    const dead = new Error('morreu');
    if (lost) p.android.hooks.lost = () => ++n >= at;
    else p.android.hooks.before = () => { if (++n >= at) throw dead; };
    const marks = new Map(p.marks);
    marks.set('treino-troca', '1');
    await p.open().base.load().catch(() => undefined);
    p.android.hooks.before = () => undefined;
    p.android.hooks.lost = () => false;
    // morto de verdade não teria limpado a marca depois da falha
    p.marks.clear();
    for (const [k, v] of marks) p.marks.set(k, v);
    const next = p.open(), got = await next.base.load();
    expect(next.base.kind, `chamada ${at}${lost ? ' (resposta perdida)' : ''}`).toBe('room');
    expect(dataDifferences(richData(), got.data)).toEqual([]);
    expect(await next.base.repo.loadSession()).toEqual(p.old.session);
    expect(p.old.writes).toBe(0);
  }
}, 60_000);

test('cópia diferente, falha ou várias interrupções: continua no banco antigo e não tenta para sempre', async () => {
  const p = phone();
  requestSwitch(p.storage);
  const real = p.android.bridge.call;
  p.android.bridge.call = async (m, i) => { const out = await real(m, i); if (m === 'check') (out as { sets: number }).sets++; return out; };
  const bad = p.open();
  await bad.base.load();
  expect([bad.base.kind, bad.results[0]?.outcome, p.android.current()]).toEqual(['indexeddb', 'different', null]);
  p.android.bridge.call = real;
  const later = p.open();
  await later.base.load();
  expect([later.base.kind, later.results.length]).toEqual(['indexeddb', 0]);

  p.marks.set('treino-troca', '3');
  const tired = p.open();
  await tired.base.load();
  expect(tired.base.kind).toBe('indexeddb');
  expect(tired.results[0]).toMatchObject({ outcome: 'failed', reason: 'foi interrompida 3 vezes' });
});

test('resposta da troca perdida e o Android mudo: ninguém abre o banco antigo', async () => {
  const p = phone();
  requestSwitch(p.storage);
  const { describe } = p.android;
  let asked = 0;
  p.android.describe = async () => { if (++asked > 1) throw new Error('mudo'); return describe(); };
  const { base } = p.open();
  await expect(base.load()).rejects.toMatchObject({ state: 'unknown' });
  expect(base.kind).toBe('unknown');
  await expect(base.recover(sampleData())).rejects.toThrow();
  p.android.describe = describe;
  const next = p.open();
  await next.base.load();
  expect(next.base.kind).toBe('room');
});

test('banco novo que não abre: não volta ao antigo; um backup escolhido vira a base nova', async () => {
  const p = phone();
  requestSwitch(p.storage);
  await p.open().base.load();
  p.android.base.broken = true;
  const { base } = p.open();
  await expect(base.load()).rejects.toMatchObject({ state: 'failed' });
  expect([base.kind, await base.rescue()]).toEqual(['room-failed', null]);
  const backup = sampleData({ water: { '2026-10-11': 900 } });
  // cortada no meio: continua pedindo o backup, sem abrir o antigo
  p.android.hooks.before = m => { if (m === 'promote') throw new Error('x'); };
  await expect(base.recover(backup)).rejects.toThrow('O backup não entrou');
  p.android.hooks.before = () => undefined;
  const again = p.open();
  await expect(again.base.load()).rejects.toMatchObject({ state: 'failed' });
  await again.base.recover(backup);
  expect((await again.base.load()).data.water).toEqual(backup.water);
  expect(again.base.kind).toBe('room');
  expect((await again.photos().list()).map(x => x.id)).toEqual(['f1']);
  expect(p.old.writes).toBe(0);
});

test('banco abre com dados de outra versão: dá para salvar uma cópia e usar um backup, e o que havia fica guardado', async () => {
  const p = phone();
  requestSwitch(p.storage);
  const { base } = p.open(), { data } = await base.load();
  await base.repo.saveData({ ...data, schemaVersion: 99 } as unknown as AppData);
  const next = p.open();
  await expect(next.base.load()).rejects.toThrow('Versão de dados desconhecida: 99');
  expect(next.base.kind).toBe('room-unreadable');
  expect(await next.base.rescue()).toMatchObject({ data: { schemaVersion: 99 }, session: { id: 's-aberto' } });
  await next.base.recover(sampleData({ water: { '2026-10-11': 900 } }));
  expect((await next.base.load()).data.water).toEqual({ '2026-10-11': 900 });
  expect((await next.base.repo.loadPrevious())?.data.schemaVersion).toBe(99);
});
