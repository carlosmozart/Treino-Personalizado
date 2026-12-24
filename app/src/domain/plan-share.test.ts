// KT04: o que vai e o que não vai no arquivo do plano, a volta de cada técnica e o arquivo malfeito.
import { describe, expect, it } from 'vitest';
import { exportPlan, planForSharing, readPlanFile, withStacks } from './plan-share';
import { planBlock } from './ai-review';
import { mergePlan } from './plan-merge';
import { emptyAppData, type Plan, type PlanExercise } from './model';
import { fromPlanExercise } from './session-start';
import { planExercise, samplePlan, workout } from './testing';
import { planPrintDays } from '../features/plan/plan-print';

const TODAY = '2026-12-22';
let n = 0;
const id = (p: string) => `${p}-${++n}`;
const only = (...list: PlanExercise[]): Plan => samplePlan(k => (k === 'SEG' ? list : []));
const read = (file: unknown) => {
  const r = readPlanFile(JSON.stringify(file), TODAY, id);
  if ('error' in r) throw new Error(r.error);
  return r;
};
const first = (p: Plan) => p.days.SEG.exercises[0]!;
const open = (ex: PlanExercise, data = emptyAppData()) => fromPlanExercise(data, ex, TODAY);

describe('C2: compartilhar sem as cargas', () => {
  const mine = () => only(planExercise('e1', 'Supino Reto', { weight: 80, lockWeight: true, tm: 100, tmSince: '2026-09-01' }));

  it('a máxima de treino não vai, o método vai, e o primeiro treino não herda 65/75/85 kg', () => {
    const file = exportPlan(mine(), false);
    const raw = JSON.stringify(file);
    expect(raw).not.toMatch(/"tm"|tmSince|lockWeight|100|80/);
    const ex = first(read(file).plan);
    expect(ex).toMatchObject({ wendler: true, weight: 0 });
    expect(ex.tm).toBeUndefined();
    const s = open(ex);
    expect(s.sets.map(x => x.weight)).toEqual([0, 0, 0]);
    expect(s.progression?.reason).toMatch(/defina a sua carga máxima de treino/);
    // só depois de a pessoa dizer a dela
    expect(open({ ...ex, tm: 60, tmSince: TODAY }).sets.map(x => x.weight)).toEqual([40, 45, 50]);
  });

  it('com histórico próprio, sem a TM, o treino abre na carga de quem importou', () => {
    const data = emptyAppData();
    data.workouts = [workout('2026-12-15', 'Supino Reto', [[10, 42.5], [10, 42.5], [10, 42.5]])];
    const ex = first(read(exportPlan(mine(), false)).plan);
    expect(open(ex, data).sets.every(x => x.weight >= 42.5 && x.weight <= 45)).toBe(true);
  });

  it('com as cargas, a TM vai e o ciclo começa no dia da importação', () => {
    expect(first(read(exportPlan(mine(), true)).plan)).toMatchObject({ weight: 80, lockWeight: true, tm: 100, tmSince: TODAY, wendler: true });
  });

  it('arquivo antigo (3.43) feito sem cargas trazia a TM: ela é descartada e o método fica', () => {
    const old = (weight: number) => ({ kind: 'treino-personalizado/plano', version: 1, plan: { name: 'X', days: { SEG: { exercises: [{ name: 'Supino', sets: 3, reps: 5, weight, tm: 100, tmSince: '2026-09-01' }] } } } });
    const r = read(old(0));
    expect(first(r.plan).tm).toBeUndefined();
    expect(first(r.plan).wendler).toBe(true);
    expect(r.notes.join(' ')).toMatch(/5\/3\/1/);
    expect(first(read(old(80)).plan).tm).toBe(100);
  });

  it('nem o PDF nem o texto para a IA trazem de volta a carga omitida', () => {
    const p = planForSharing(mine(), { loads: false, notes: false });
    expect(JSON.stringify(planPrintDays(p))).not.toMatch(/\d kg/);
    expect(planBlock(p).join('\n')).not.toMatch(/80|100/);
    expect(first(mine()).tm).toBe(100); // o plano de quem manda não muda
  });
});

describe('dados pessoais e textos livres', () => {
  const p = (): Plan => {
    const plan = only(planExercise('e1', 'Agachamento', { tip: 'cuidado com a hérnia' }));
    plan.description = 'para a minha lombar'; plan.trainingTime = '06:30';
    plan.days.SEG.note = 'remédio às 7h';
    return { ...plan, rotation: { order: ['SEG', 'rest'], perWeek: 3, restartAt: '2026-12-01T10:00:00.000Z' } } as Plan;
  };
  it('observações e dicas só vão se a pessoa marcar; horário e datas nunca', () => {
    expect(JSON.stringify(exportPlan(p(), true))).not.toMatch(/hérnia|lombar|remédio|06:30|restartAt|createdAt|updatedAt/);
    const r = read(exportPlan(p(), false, true)).plan;
    expect(r.description).toBe('para a minha lombar');
    expect(r.days.SEG.note).toBe('remédio às 7h');
    expect(first(r).tip).toBe('cuidado com a hérnia');
    expect(r.trainingTime).toBe('');
    expect(r.rotation).toEqual({ order: ['SEG', 'rest'], perWeek: 3 });
  });
});

describe('ida e volta de cada técnica', () => {
  const cases: Record<string, Partial<PlanExercise>> = {
    'descanso zero': { restSeconds: 0 }, 'descanso curto': { restSeconds: 10 }, 'descanso longo': { restSeconds: 240 },
    faixa: { repMin: 8, repMax: 12, reps: 12 }, incremento: { increment: 1.25 },
    tempo: { mode: 'time', seconds: 45, weight: 10 }, cardio: { mode: 'cardio', sets: 1, minutes: 25, km: 4.2, restSeconds: 0, weight: 0 },
    alternativas: { alternatives: [{ name: 'Flexão', mode: 'reps' }, { name: 'Esteira', mode: 'cardio' }] },
    'por lado': { perSide: true, sideRestSeconds: 20 }, superset: { superset: 's1', supersetRest: 15 }, opcional: { optional: true },
    'back-off': { backoff: { percent: 80, reps: 12 } }, 'última na falha': { toFailure: true }, 'todas na falha': { toFailure: 'all' }, 'algumas na falha': { toFailure: [1, 3] },
    'drop-set no fim': { finisher: { technique: 'drop', sets: 2 } }, 'rest-pause no fim': { finisher: { technique: 'restpause', sets: 1 } },
    'segurar a repetição': { repHold: 4 }, aquecimento: { warmupSets: 2 }, 'carga travada': { lockWeight: true }, dica: { tip: 'cotovelo fechado' }
  };
  it.each(Object.entries(cases))('%s', (_name, extra) => {
    const ex = planExercise('e1', 'Supino Reto', extra);
    const r = read(exportPlan(only(ex), true, true));
    const { id: _id, ...back } = first(r.plan);
    const { id: _e, ...sent } = ex;
    expect(back).toEqual(sent);
    expect(r.notes.filter(x => !/cargas/.test(x))).toEqual([]);
  });

  it('o plano: progressão linear, segundo treino do dia e rotação', () => {
    const p = samplePlan();
    p.progression = 'linear'; p.days.SEG.second = 'TER';
    const r = read(exportPlan(p, false)).plan;
    expect(r.progression).toBe('linear');
    expect(r.days.SEG.second).toBe('TER');
  });

  it('a pilha da máquina vem à parte e só entra se a pessoa confirmar', () => {
    const r = read(exportPlan(only(planExercise('e1', 'Leg Press', { stack: [10, 20, 35] })), false));
    const ex = first(r.plan);
    expect(ex.stack).toBeUndefined();
    expect(r.stacks).toEqual([{ id: ex.id, name: 'Leg Press', stack: [10, 20, 35] }]);
    expect(first(withStacks(r.plan, r.stacks)).stack).toEqual([10, 20, 35]);
    expect(first(mergePlan(only(), withStacks(r.plan, r.stacks)).plan).stack).toEqual([10, 20, 35]);
  });
});

describe('arquivo de outra versão ou malfeito', () => {
  const file = (exercises: unknown[], extra: object = {}) => ({ kind: 'treino-personalizado/plano', version: 1, plan: { name: 'X', days: { SEG: { exercises } } }, ...extra });
  it('de uma versão mais nova: pede para atualizar em vez de ler pela metade', () => {
    const r = readPlanFile(JSON.stringify(file([{ name: 'Supino' }], { version: 2 })), TODAY, id);
    expect('error' in r && r.error).toMatch(/versão mais nova/);
  });
  it('avisa o que foi adaptado', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `Ex ${i}`, sets: 3, reps: 10 }));
    expect(read(file(many)).notes.join(' ')).toMatch(/2 exercícios .*limite de 10/);
    expect(read(file([{ name: 'Supino', sets: 99, reps: 10 }])).notes.join(' ')).toMatch(/Supino/);
    expect(read(file([{ name: 'Supino', sets: 3, reps: 10 }, { sets: 3 }])).notes.join(' ')).toMatch(/sem nome/);
    expect(read(file([{ name: 'Supino', sets: 3, reps: 10 }])).notes).toEqual([]);
  });
  it('pilha, técnica e faixa impossíveis não entram', () => {
    const r = read(file([{ name: 'Supino', sets: 3, reps: 10, repMin: 12, repMax: 8, stack: ['x', -5, 1e9], finisher: { technique: 'mágica', sets: 9 }, warmupSets: 40, restSeconds: -3 }]));
    expect(r.stacks).toEqual([]);
    expect(first(r.plan)).toMatchObject({ repMin: 8, repMax: 12, warmupSets: 5, restSeconds: 0 });
    expect(first(r.plan).finisher).toBeUndefined();
  });
});
