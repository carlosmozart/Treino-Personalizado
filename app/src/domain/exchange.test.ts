// @vitest-environment node
// KT15.5: arquivos que entram e saem. As respostas daqui são repetidas em Kotlin pelo ExchangeTest:
// `npx vitest run domain/exchange -u` refaz os casos.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { parseAiPlan } from './ai-plan';
import { aiPlanToPlan } from './ai-plan-import';
import { readBackup } from './backup';
import { decryptBackup, type EncryptedBackup } from './backup-crypto';
import { flat, runExchange } from './exchange-compare';
import v2Locked from './fixtures/backup-v2-com-senha.json?raw';
import v3Locked from './fixtures/backup-v3-com-senha.json?raw';
import sealed from '../../../tests/contratos/trocas/com-senha.json';
import { parseWhen, readImportFile } from './import-apps';
import { BASES, brokenCases, changed, edited, exchangeCases, oldBackup, oldCases, type ExchangeCase } from './testing-exchange';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env, zone = env.TZ;
beforeAll(() => { env.TZ = 'America/Sao_Paulo'; });
afterAll(() => { if (zone === undefined) delete env.TZ; else env.TZ = zone; });

/** Do arquivo estragado que ainda abre basta saber que abriu: os dados inteiros já estão nos outros casos. */
function answer(c: ExchangeCase): unknown {
  env.TZ = c.timeZone ?? 'America/Sao_Paulo';
  const got = JSON.parse(JSON.stringify(runExchange(edited(c)))) as { kind?: string };
  return c.edit && got?.kind === 'ok' ? { kind: 'ok' } : got;
}

test('os casos que o Android repete', async () => {
  const cases = exchangeCases(21), broken = brokenCases(22);
  const lines = (list: readonly unknown[]) => list.map(x => JSON.stringify(x)).join(',\n');
  const solved = cases.map(c => ({ ...c, expected: answer(c) }));
  // o texto de onde saem os estragados vai uma vez só, no começo do arquivo
  const small = broken.map(({ id, ask, edit, ...c }) => ({ id, base: ask.do === 'backup' ? 'backup' : 'plano', edit, expected: answer({ id, ask, edit: edit!, ...c }) }));
  const reasons = new Set(small.flatMap(c => ('reason' in (c.expected as object) ? [(c.expected as { reason: string }).reason] : [])));
  expect(reasons.size).toBeGreaterThan(150);
  expect(small.filter(c => (c.expected as { kind?: string }).kind === 'ok').length).toBeGreaterThan(100);
  await expect(`[\n${lines(solved)}\n]\n`).toMatchFileSnapshot('../../../tests/contratos/trocas/casos.json');
  // no backup do app antigo quase tudo abre: guarda só o que ficou diferente do arquivo bom
  const good = flat(runExchange(oldBackup(JSON.parse(BASES.antigo) as Record<string, unknown>)));
  const old = oldCases(23).map(({ id, edit }) => {
    const got = flat(runExchange(oldBackup(changed(BASES.antigo, edit))));
    // assunto recusado inteiro: basta o relatório, os dados dele somem todos
    const lost = 'report.rejectedKeys.0.key' in got;
    return { id, edit, expected: Object.fromEntries([...new Set([...Object.keys(good), ...Object.keys(got)])].filter(k => good[k] !== got[k] && (!lost || k.startsWith('report'))).sort().map(k => [k, got[k] ?? null])) };
  });
  await expect(`[\n${lines(old)}\n]\n`).toMatchFileSnapshot('../../../tests/contratos/trocas/antigos.json');
  await expect(`{"bases": ${JSON.stringify(BASES)},\n"cases": [\n${lines(small)}\n]}\n`).toMatchFileSnapshot('../../../tests/contratos/trocas/estragados.json');
}, 30_000);

test('o arquivo com senha feito pelo Kotlin abre aqui', async () => {
  expect(await decryptBackup(sealed.file as EncryptedBackup, sealed.password)).toEqual(JSON.parse(sealed.content));
  for (const text of [v2Locked, v3Locked]) expect((await readBackup(text, 'errada')).kind).toBe('invalid');
}, 30_000);

test('valores de uma resposta, um por linha', () => {
  expect(flat({ a: [1, { b: 'x' }], c: [], d: null, e: undefined })).toEqual({ 'a.0': '1', 'a.1.b': 'x', c: '[]', d: 'null' });
});

test('IA: a carga quebrada não é arredondada, e dois treinos no mesmo dia são juntados', () => {
  const ai = parseAiPlan('[PLANO]\nDIA|SEG|A|peito|\nEX|Supino|forca|3|10|42,5|\nEX|Rosca|forca|0.4|10||\nDIA|SEG|B|costas|\nEX|Remada|forca|3|10|22.5|\n[FIM]')!;
  const { plan, notes, dayCount, exerciseCount } = aiPlanToPlan(ai, { id: 'p', name: '', today: '2026-10-15', makeId: () => 'x', isCardioName: () => false });
  expect(plan.days.SEG.exercises.map(e => [e.name, e.sets, e.weight])).toEqual([['Supino', 3, 42.5], ['Rosca', 3, 0], ['Remada', 3, 22.5]]);
  expect([dayCount, exerciseCount]).toEqual([1, 3]);
  expect(notes).toEqual(['Um dia da semana veio mais de uma vez: os exercícios foram juntados.']);
});

test('importar: data que não existe é recusada, e dois treinos no mesmo minuto têm ids diferentes', () => {
  expect(parseWhen('11/15/2026 08:30')).toBeNull();
  expect(parseWhen('2026-02-31 08:00:00')).toBeNull();
  const row = (s: string) => `2026-10-05 18:30:${s},A,1h,Squat (Barbell),1,100,5,0,0`;
  const read = () => readImportFile(['Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds', row('00'), row('20')].join('\n'))!.workouts.map(w => w.id);
  expect(new Set(read()).size).toBe(2);
  expect(read()).toEqual(read());
});
