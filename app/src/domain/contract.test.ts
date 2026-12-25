// @vitest-environment node
// KT14: os casos de tests/contratos/treino no motor em TypeScript. Os de `gerados/` saem daqui, com
// sorteio fixo, e o ContractTest os repete em Kotlin: `npx vitest run domain/contract -u` refaz.
import { afterAll, describe, expect, it, vi } from 'vitest';
import type * as ProgressionModule from './progression';
import { EXERCISE_LIBRARY, equipmentTag, groupOf } from '../data/exercise-library';
import { isAssisted } from './assisted';
import { isBodyweight } from './load';
import { liftOf } from './strength-levels';
import { guessBar, isBarbell } from './plates';
import { classCases, drawCases, healthCases, measureCases, planCases, queryCases, readSets, rewardCases, runCase, sessionCases, type ContractCase } from './testing-contract';
import { isCompound } from './warmup';
import { liftsBodyweight } from './workouts';

vi.mock('./progression', async original => {
  const real = await original<typeof ProgressionModule>();
  return { ...real, suggestProgression: real.decideProgression };
});

const files = import.meta.glob<ContractCase[]>('../../../tests/contratos/treino/*.json', { eager: true, import: 'default' });
const index = Object.entries(files).find(([f]) => f.endsWith('/indice.json'))![1] as unknown as string[];
const cases = Object.entries(files).filter(([f]) => !f.endsWith('/indice.json')).flatMap(([, list]) => list);
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const zone = env.TZ;
afterAll(() => { if (zone === undefined) delete env.TZ; else env.TZ = zone; });

describe('contrato do motor de treino', () => {
  it('nenhum caso fica de fora, e nenhum id se repete', () => {
    expect(cases.map(c => c.id).sort()).toEqual([...index].sort());
    expect(new Set(index).size).toBe(index.length);
  });
  it.each(cases.map(c => [c.id, c] as const))('%s', (_id, c) => {
    env.TZ = c.timeZone ?? 'America/Sao_Paulo';
    const { got, want } = runCase(c);
    expect(got).toEqual(want);
  });
});

describe('casos sorteados', () => {
  const drawn = drawCases(400, 14);
  const lines = (list: readonly unknown[]) => `[\n${list.map(x => JSON.stringify(x)).join(',\n')}\n]\n`;
  const solved = (list: readonly ContractCase[]) => list.map(c => ({ ...c, expected: runCase(c).got })) as ContractCase[];

  it('aberturas, medidas, saúde, consultas e treinos em andamento, para o Kotlin repetir', async () => {
    await expect(lines(solved(drawn))).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/aberturas.json');
    await expect(lines(solved(measureCases(drawn)))).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/medidas.json');
    await expect(lines(solved(healthCases(400, 15)))).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/saude.json');
    env.TZ = 'America/Sao_Paulo';
    await expect(lines(solved(queryCases(150, 16)))).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/consultas.json');
    await expect(lines(solved(sessionCases(400, 17)))).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/sessoes.json');
  }, 30_000);

  it('calendário e recompensas, para o Kotlin repetir', async () => {
    env.TZ = 'America/Sao_Paulo';
    await expect(lines(solved([...rewardCases(240, 18), ...classCases(19)]))).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/recompensas.json');
  }, 30_000);

  it('montar e editar planos, para o Kotlin repetir', async () => {
    env.TZ = 'America/Sao_Paulo';
    await expect(lines(solved(planCases(300, 20)))).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/planos.json');
  }, 30_000);

  it('o que o nome diz, em toda a biblioteca', async () => {
    const extra = ['Graviton', 'Mergulho na Máquina', 'Supino Smith (Halteres)', 'Terra (Barra Hexagonal)', 'Tríceps W', 'Pull-up', 'Chin Up', 'Remada Invertida (Peso do Corpo)', 'Afundo Reverso (Barra)'];
    const names = [...new Set([...Object.values(EXERCISE_LIBRARY).flat(), ...extra])];
    const rows = names.map(name => ({
      name, group: groupOf(name), lift: liftOf(name), bar: guessBar(name), is: Object.entries({ assisted: isAssisted(name), bodyweight: isBodyweight(name), barbell: isBarbell(name), dumbbells: equipmentTag(name) === 'Halteres', compound: isCompound(name), lifts: liftsBodyweight(name) }).filter(([, yes]) => yes).map(([k]) => k)
    }));
    await expect(lines(rows)).toMatchFileSnapshot('../../../tests/contratos/treino/gerados/nomes.json');
  });

  // KT14: o que vale em qualquer caso, e não só nos escolhidos a dedo
  it('propriedades gerais', () => {
    for (const c of solved(drawn)) {
      if (c.kind !== 'abertura') continue;
      const ex = c.plan!.days.SEG![0]!, d = c.expected.decision, work = readSets(c.expected.sets).filter(s => s.kind === 'work');
      // a carga pertence ao equipamento
      if (d && ex.stack && d.code !== 'CYCLE_WITHOUT_MAX') for (const s of work) expect([...ex.stack, 0], c.id).toContain(s.weight);
      // a explicação corresponde à decisão final
      if (d?.kind === 'up') expect(d.code, c.id).toMatch(/^(MORE_LOAD|LESS_ASSISTANCE|NO_ASSISTANCE|MORE_REPS)$/);
      if (d?.kind === 'deload') expect(d.code, c.id).toBe('STALLED');
      // sessão excluída não muda a carga: só treinos leves nunca promovem
      const onlyLight = { ...c, history: c.history.map(w => ({ ...w, light: 'carga' as const })) };
      expect((runCase(onlyLight).got as typeof c.expected).decision?.kind ?? 'keep', c.id).toBe('keep');
      // o dia leve não aumenta a dificuldade
      const normal = { ...c };
      delete normal.light;
      const before = readSets((runCase(normal).got as typeof c.expected).sets).filter(s => s.kind === 'work');
      const after = readSets((runCase({ ...normal, light: 'carga' as const }).got as typeof c.expected).sets).filter(s => s.kind === 'work');
      expect(after.length, c.id).toBeLessThanOrEqual(before.length);
      after.forEach((s, i) => (isAssisted(ex.name) ? expect(s.weight, c.id).toBeGreaterThanOrEqual(before[i]!.weight) : expect(s.weight, c.id).toBeLessThanOrEqual(before[i]!.weight)));
      // a isometria não gera 1RM
      if (ex.mode === 'time') for (const m of measureCases([c])) expect((runCase(m).got as { oneRepMax: number | null }).oneRepMax).toBeNull();
    }
  });
});
