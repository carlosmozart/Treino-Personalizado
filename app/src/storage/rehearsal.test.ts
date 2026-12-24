// KT12: o ensaio da cópia. As chamadas do primeiro teste ficam em fixtures/copy-sequence.json, que o CopySequenceTest
// repete no Room de verdade. Mudou de propósito? `npx vitest run storage/rehearsal -u`.
import { expect, test } from 'vitest';
import { emptyAppData, type AppData } from '../domain/model';
import { migrateLegacy } from '../domain/legacy/migrate';
import { parseLegacyData } from '../domain/legacy/validate';
import { LEGACY_FIXTURE } from '../domain/legacy/fixture';
import { readBackup } from '../domain/backup';
import backupV3 from '../domain/fixtures/backup-v3.json' with { type: 'json' };
import { startSession } from '../domain/session-start';
import { sampleData, workout } from '../domain/testing';
import { CATEGORIES } from './records';
import { dataDifferences, derivedDifferences, differentPaths } from './rehearsal-check';
import { rehearsalLines, rehearse as rehearseWith, type CopyBridge, type CopySource } from './rehearsal';
import { richData } from './testing-data';
import { memoryCopy, type Step } from './testing-native';

const NOW = new Date('2026-10-12T13:00:00.000Z');
/** Blocos pequenos: a imagem de teste vai em vários. */
const rehearse = (bridge: CopyBridge, source: CopySource, now: Date, signal?: AbortSignal) => rehearseWith(bridge, source, now, { block: 200, ...(signal ? { signal } : {}) });
type Photo = Awaited<ReturnType<CopySource['photos']>>[number];

function blob(size: number, seed: number) {
  const bytes = new Uint8Array(size);
  for (let i = 0, n = seed; i < size; i++) { n = (n * 48271) % 2147483647; bytes[i] = n; }
  return new Blob([bytes], { type: 'image/jpeg' });
}
const photo = (id: string, extra: object = {}): Photo => ({ id, date: '2026-10-01', pose: 'frente', createdAt: '2026-10-01T10:00:00.000Z', w: 960, h: 1280, thumb: blob(300, id.length), ...extra });

/** Uma origem que se pode mudar no meio, como o app faria. */
function origin(data: AppData, o: { session?: unknown; previous?: AppData; photos?: Photo[]; full?: Record<string, Blob> } = {}) {
  const now = { data, session: o.session ?? null, previous: o.previous ? { at: '2026-10-11T09:00:00.000Z', data: o.previous } : null, photos: o.photos ?? [], full: o.full ?? {} };
  const source: CopySource = { read: async () => now, photos: async () => now.photos, full: async id => now.full[id] };
  return { now, source };
}
const full = (steps?: Step[]) => ({
  ...memoryCopy(steps),
  ...origin(richData(), {
    session: startSession(richData(), 'p1', 'SEG', NOW, 's-aberto'), previous: sampleData({ workouts: [workout('2026-09-01', 'Supino', [[8, 40]])] }),
    // um id que não serve de nome de arquivo, e uma foto sem a imagem grande
    photos: [photo('f1', { pose: 'lado', futuro: [1] }), photo('../../fora do lugar'), photo('sem-grande')],
    full: { f1: blob(700, 3), '../../fora do lugar': blob(40, 5) }
  })
});

test('copia e confere tudo, para uma pessoa com tudo e para quem acabou de chegar', async () => {
  const steps: Step[] = [];
  const side = full(steps), before = structuredClone(side.now.data);
  const r = await rehearse(side.bridge, side.source, NOW);
  expect(r).toMatchObject({ outcome: 'same', differences: [], restarts: 0, resumed: false, reopened: true, photos: 3, notes: ['1 foto já estava sem a imagem grande na origem'] });
  expect(Object.keys(r.parts).sort()).toEqual([...CATEGORIES].sort());
  expect(side.now.data).toEqual(before);
  expect(side.current(), 'a cópia é apagada').toBeNull();

  const fresh = origin(emptyAppData());
  expect(await rehearse(side.bridge, fresh.source, NOW)).toMatchObject({ outcome: 'same', photos: 0, notes: [], differences: [] });

  // interrompido no meio das fotos, e com uma parte repetida: continua da mesma geração
  let calls = 0;
  side.hooks.before = m => { if (m === 'photoBlock' && ++calls === 2) throw new Error('app fechado'); };
  expect(await rehearse(side.bridge, side.source, NOW)).toMatchObject({ outcome: 'failed' });
  side.hooks.before = () => undefined;
  expect(await rehearse(side.bridge, side.source, NOW)).toMatchObject({ outcome: 'same', resumed: true });
  await expect(`[\n${steps.map(s => JSON.stringify(s)).join(',\n')}\n]\n`).toMatchFileSnapshot('./fixtures/copy-sequence.json');
});

test('dados do 2.x, backup 3.x e histórico extenso passam sem diferença', async () => {
  const legacy = migrateLegacy(parseLegacyData(LEGACY_FIXTURE), NOW).data;
  const old = await readBackup(JSON.stringify(backupV3));
  const long = sampleData({ workouts: Array.from({ length: 1000 }, (_, i) => workout(new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10), `Exercício ${i % 25}`, Array.from({ length: 15 }, () => [8, 20 + (i % 40) * 2.5] as [number, number]), `w${i}`)) });
  if (old.kind !== 'ok') throw new Error(old.kind);
  for (const data of [legacy, old.data, long]) {
    const r = await rehearse(memoryCopy().bridge, origin(data).source, NOW);
    expect(r).toMatchObject({ outcome: 'same', differences: [] });
  }
  expect(legacy.workouts.some(w => w.entries.some(e => e.aggregated))).toBe(true);
}, 30_000);

test('interromper em qualquer chamada: o próximo ensaio continua e fica igual', async () => {
  const steps: Step[] = [];
  const whole = full(steps);
  await rehearse(whole.bridge, whole.source, NOW);
  const total = steps.length, stored = steps.findLastIndex(s => s.method === 'send');
  expect(total).toBeGreaterThan(60);
  for (let stop = 1; stop < total - 1; stop++) for (const lost of [false, true]) {
    const side = full(), seen: string[] = [];
    let n = 0;
    // a ponte cai de vez: antes de chegar, ou depois de o Android já ter feito
    side.hooks.before = () => { if (++n > stop || (n === stop && !lost)) throw new Error('fora do ar'); };
    side.hooks.lost = () => lost && n === stop;
    expect((await rehearse(side.bridge, side.source, NOW)).outcome).toBe('failed');
    side.hooks.before = m => { seen.push(m); };
    side.hooks.lost = () => false;
    const r = await rehearse(side.bridge, side.source, NOW);
    expect(r, `parada ${stop}`).toMatchObject({ outcome: 'same', differences: [], resumed: stop > 1 || lost });
    // depois de gravar, não manda os lotes de novo
    if (stop > stored + 1) expect(seen.filter(m => m === 'stage')).toEqual([]);
  }
}, 60_000);

test('uma resposta perdida no meio não duplica nada', async () => {
  const side = full();
  let once = true;
  side.hooks.lost = m => m === 'send' && once && !(once = false);
  expect(await rehearse(side.bridge, side.source, NOW)).toMatchObject({ outcome: 'same', resumed: false });
});

test('origem que muda recomeça do zero; se não para de mudar, desiste sem travar', async () => {
  const side = full();
  let changes = 1;
  side.hooks.before = m => { if (m === 'check' && changes-- > 0) side.now.data = { ...side.now.data, water: { '2026-10-12': 100 + changes } }; };
  expect(await rehearse(side.bridge, side.source, NOW)).toMatchObject({ outcome: 'same', restarts: 1, resumed: false });
  changes = 99;
  expect(await rehearse(side.bridge, side.source, NOW)).toMatchObject({ outcome: 'failed', reason: 'os dados não pararam de mudar' });
  expect(side.current()).toBeNull();
  // interrompido, e a origem mudou antes do próximo: não aproveita a cópia velha
  changes = 0;
  side.hooks.before = m => { if (m === 'check') throw new Error('x'); };
  await rehearse(side.bridge, side.source, NOW);
  side.hooks.before = () => undefined;
  side.now.data = { ...side.now.data, water: { '2026-10-12': 5 } };
  expect(await rehearse(side.bridge, side.source, NOW)).toMatchObject({ outcome: 'same', resumed: false });
});

test('sem espaço e tempo esgotado: diz o motivo e a origem fica como estava', async () => {
  const side = full(), before = structuredClone(side.now.data);
  side.hooks.before = m => { if (m === 'photoBlock') throw Object.assign(new Error('x'), { code: 'NO_SPACE' }); };
  expect(await rehearse(side.bridge, side.source, NOW)).toMatchObject({ outcome: 'failed', reason: 'falta espaço no aparelho' });
  expect(side.current(), 'libera o que tinha ocupado').toBeNull();
  const stop = new AbortController();
  side.hooks.before = m => { if (m === 'photo') stop.abort(); };
  const r = await rehearse(side.bridge, side.source, NOW, stop.signal);
  expect(r).toMatchObject({ outcome: 'failed', reason: expect.stringContaining('continua de onde parou') as string });
  expect(side.now.data).toEqual(before);
});

test('qualquer campo perdido aparece, sem mostrar valor nem o que a pessoa escreveu', async () => {
  const spoil = async (change: (records: { c: string; id: string; v: Record<string, never> }[]) => void) => {
    const side = full();
    const call = side.bridge.call;
    const r = await rehearse({ call: async (m, i) => { const out = await call(m, i); if (m === 'page') change((out as { records: never }).records); return out; } }, side.source, NOW);
    expect(r.outcome).toBe('different');
    return r.differences;
  };
  const one = (c: string, change: (v: Record<string, never>) => void) => spoil(list => { const r = list.find(x => x.c === c); if (r) change(r.v); });
  expect(await one('settings', v => { v.exerciseSteps = { 'supino reto': 5 } as never; })).toContain('settings › exerciseSteps');
  expect(await one('workouts', v => { delete v.date; })).toContain('workouts › date');
  expect(await spoil(list => { const at = list.findIndex(r => r.c === 'water'); if (at >= 0) list.splice(at, 1); })).toContain('water: faltam 1');
  const text = (await spoil(list => { for (const r of list) if (r.c === 'measurements') r.v = { 'braço do Fulano': 1 } as never; })).join();
  expect(text).toContain('measurements');
  expect(text).not.toMatch(/Fulano|cintura|2026/);
});

test('comparação: ausente e undefined são o mesmo; zero, null, vazio e NaN não', () => {
  expect(differentPaths({ a: 1, b: undefined }, { a: 1 })).toEqual([]);
  expect(differentPaths({ a: 0 }, { a: -0 })).toEqual([]);
  for (const [a, b] of [[0, null], [null, undefined], [{}, undefined], [[], {}], [NaN, null], ['1', 1]]) expect(differentPaths({ x: a }, { x: b })).toEqual([['x']]);
  const data = richData(), moved = { ...data, workouts: [...data.workouts].reverse() };
  expect(dataDifferences(data, moved)).toEqual(['workouts: fora de ordem']);
  const lighter = structuredClone(data);
  lighter.workouts[1]!.entries[0]!.sets[0]!.weight = 60;
  expect(derivedDifferences(data, lighter, NOW)).toEqual(expect.arrayContaining(['conta: volume', 'conta: recordes', 'conta: próxima sugestão']));
});

test('as linhas do relatório não levam valores', async () => {
  const side = full();
  const text = rehearsalLines(await rehearse(side.bridge, side.source, NOW)).join('\n');
  expect(text).toContain('banco versão 1');
  expect(text).toContain('workouts 2');
  expect(text).not.toMatch(/Supino|Pessoa|80[.,]/);
});
