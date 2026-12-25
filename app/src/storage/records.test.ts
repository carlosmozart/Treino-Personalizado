import { expect, it } from 'vitest';
import type { AppData } from '../domain/model';
import { normalizeExerciseName } from '../domain/text';
import { isAssisted } from '../domain/assisted';
import contract from '../platform/fixtures/native-bridge.json' with { type: 'json' };
import { sampleData, workout } from '../domain/testing';
import { CATEGORIES, diffData, diffEntries, mergeData, joinRecords, MAX_CHANGES, MAX_PART_CHARS, splitData, splitParts, type Entry, type RecordChange } from './records';
import { richData } from './testing-data';

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const all = (data: AppData) => [...splitData(data)].flatMap(([c, list]) => list.map(([id, v]) => ({ c, id, v })));

it('fala das mesmas categorias, limites e nomes que o Kotlin', () => {
  expect(CATEGORIES).toEqual(contract.dataCategories);
  expect({ changes: MAX_CHANGES, partChars: MAX_PART_CHARS }).toEqual(contract.dataLimits);
  for (const [name, want] of Object.entries(contract.exerciseNames)) expect({ key: normalizeExerciseName(name), assisted: isAssisted(name) }).toEqual(want);
});

it('separa e junta sem perder nada: vazio, ausente, repetido e campo desconhecido', () => {
  const data = richData();
  expect(joinRecords(plain(all(data)))).toEqual(plain(data));
  expect(all(data).filter(r => r.c === 'profile.weighIns').map(r => r.id)).toEqual(['2026-10-01', '2026-10-01#2', '2026-10-08']);
  expect(joinRecords([])).toBeNull();
  expect(() => joinRecords([{ c: 'water', id: '2026-10-01', v: 1 }])).toThrow(/parte principal/);
  // todo campo dos dados de exemplo passa por alguma categoria: nenhuma fica sem teste
  expect(CATEGORIES.filter(c => !splitData(data).has(c))).toEqual([]);
});

it('manda só o que mudou', () => {
  const data = richData();
  expect(diffData(data, plain(data))).toEqual([]);
  const next = { ...data, water: { ...data.water, '2026-10-09': 250 }, workouts: [...data.workouts, workout('2026-10-10', 'Supino', [[8, 40]], 'novo')] };
  expect(diffData(data, next).map(c => `${c.c}:${c.id}`)).toEqual(['water:2026-10-09', 'workouts:novo']);
});

it('chega sempre à mesma lista, com qualquer troca de ordem', () => {
  let seed = 7;
  const random = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const shuffled = (): Entry[] => {
    const ids = 'abcdefgh'.split('').filter(() => random(3) > 0);
    for (let i = ids.length - 1; i > 0; i--) { const j = random(i + 1); [ids[i], ids[j]] = [ids[j]!, ids[i]!]; }
    return ids.map(id => [id, random(2)]);
  };
  for (let n = 0; n < 500; n++) {
    const before = shuffled(), after = shuffled();
    const list = [...before];
    for (const change of diffEntries('water', before, after)) {
      const at = list.findIndex(([id]) => id === change.id);
      if ('del' in change) { list.splice(at, 1); continue; }
      const entry: Entry = [change.id, 'v' in change ? change.v : list[at]![1]];
      if (change.after === undefined) { if (at >= 0) list[at] = entry; else list.push(entry); continue; }
      if (at >= 0) list.splice(at, 1);
      list.splice(change.after === null ? 0 : list.findIndex(([id]) => id === change.after) + 1, 0, entry);
    }
    expect(list).toEqual(after);
  }
});

it('divide o envio pelos dois limites', () => {
  const changes: RecordChange[] = Array.from({ length: 5 }, (_, i) => ({ c: 'water', id: `d${i}`, v: 'x'.repeat(i === 2 ? 500 : 10) }));
  expect(splitParts(changes, 2, 10_000).map(p => p.length)).toEqual([2, 2, 1]);
  expect(splitParts(changes, 100, 200).map(p => p.length)).toEqual([2, 1, 2]);
  expect(splitParts([])).toEqual([[]]);
  expect(splitParts(diffData(null, sampleData())).flat()).toEqual(diffData(null, sampleData()));
});

it('junta o que cada lado mudou, e repetir não muda nada', () => {
  const before = sampleData({ water: { '2026-10-01': 500, '2026-10-02': 700 }, workouts: ['a', 'b', 'c'].map(id => workout('2026-10-01', 'Supino', [[8, 40]], id)) });
  const [a, b, c] = before.workouts as [AppData['workouts'][number], AppData['workouts'][number], AppData['workouts'][number]];
  const theirs: AppData = { ...before, settings: { ...before.settings, theme: 'light' }, water: { '2026-10-01': 900 }, workouts: [a, c] };
  const { previewBeforeStart: _p, ...settings } = { ...before.settings, restSeconds: 45 };
  const mine: AppData = { ...before, settings, water: { ...before.water, '2026-10-03': 100 }, workouts: [workout('2026-10-01', 'Remo', [[8, 40]], 'n'), a, b, c, workout('2026-10-02', 'Remo', [[8, 50]], 'd')] };
  const merged = mergeData({ ...before, settings: { ...before.settings, previewBeforeStart: true } }, mine, { ...theirs, settings: { ...theirs.settings, previewBeforeStart: true } });
  expect(merged.settings).toEqual({ ...settings, theme: 'light' });
  expect(merged.water).toEqual({ '2026-10-01': 900, '2026-10-03': 100 });
  // o treino apagado do outro lado não volta, e os novos entram nos seus lugares
  expect(merged.workouts.map(w => w.id)).toEqual(['n', 'a', 'c', 'd']);
  expect(mergeData(before, before, theirs)).toBe(theirs);
  expect(diffData(merged, mergeData(theirs, merged, merged))).toEqual([]);
  // campo tirado daqui não volta
  const { theme: _, ...plainSettings } = theirs.settings;
  expect('theme' in mergeData(theirs, { ...theirs, settings: plainSettings }, { ...theirs, water: {} }).settings).toBe(false);
  // os dois mexeram no mesmo campo: vale o daqui
  expect(mergeData(before, { ...before, settings: { ...before.settings, theme: 'dark' } }, theirs).settings.theme).toBe('dark');
});
