// Pacote rápido do openGym 1.4.6 (Y10, Y11, Y12) e o Início organizável (Y5).
import { describe, expect, it } from 'vitest';
import { filterLibrary, libraryEntries } from '../data/exercise-library';
import { weekStartOf } from './dates';
import { applyFinisher, finisherPatch, finisherSummary, trailingTechnique } from './finisher';
import { homeLayout } from './home-layout';
import type { WorkoutEntry } from './model';
import { entryToPlanExercise } from './plan-edit';
import { initialSets } from './session-start';
import type { SessionSet } from './session-types';
import { sampleData, workout } from './testing';

const set = (weight: number, reps: number, technique?: 'drop' | 'restpause'): SessionSet =>
  ({ weight, reps, kind: 'work', done: false, ...(technique ? { technique } : {}) });

describe('Y12: drop-set e rest-pause no plano', () => {
  it('as séries do fim com a mesma técnica (a primeira nunca conta)', () => {
    expect(trailingTechnique([set(60, 10), set(60, 10), set(48, 8, 'drop')])).toEqual({ technique: 'drop', sets: 1 });
    expect(trailingTechnique([set(60, 10), set(48, 8, 'drop'), set(38, 8, 'drop')])).toEqual({ technique: 'drop', sets: 2 });
    expect(trailingTechnique([set(60, 10), set(60, 4, 'restpause'), set(60, 10)])).toBeNull();
    expect(trailingTechnique([set(60, 10)])).toBeNull();
  });

  it('o treino abre com as últimas séries marcadas: drop cai uns 20%; rest-pause, menos repetições', () => {
    const drop = applyFinisher([set(60, 10), set(60, 10), set(60, 10)], { technique: 'drop', sets: 1 });
    expect(drop[2]).toMatchObject({ technique: 'drop', weight: 48, reps: 10 });
    expect(drop[1]!.technique).toBeUndefined();
    const rp = applyFinisher([set(60, 10), set(60, 10)], { technique: 'restpause', sets: 3 });
    // nunca a primeira série
    expect(rp.map(s => s.technique)).toEqual([undefined, 'restpause']);
    expect(rp[1]).toMatchObject({ weight: 60, reps: 4 });
    // com a última vez, usa as cargas e repetições dela
    const last = applyFinisher([set(60, 10), set(60, 10)], { technique: 'drop', sets: 1 }, [{ weight: 60, reps: 10 }, { weight: 45, reps: 12, technique: 'drop' }]);
    expect(last[1]).toMatchObject({ weight: 45, reps: 12 });
  });

  it('resumo do plano: as séries normais e as da técnica', () => {
    expect(finisherSummary(4, { technique: 'drop', sets: 1 })).toEqual({ straight: 3, extra: ' + 1 drop-set' });
    expect(finisherSummary(3, undefined)).toEqual({ straight: 3, extra: '' });
  });

  it('salvar no plano a partir de um treino feito leva o drop-set, sem ele puxar a carga e a faixa', () => {
    const e: WorkoutEntry = { key: 'supino', name: 'Supino', mode: 'reps', perSide: true, sets: [
      { reps: 10, weight: 60, kind: 'work' }, { reps: 8, weight: 60, kind: 'work' }, { reps: 12, weight: 45, kind: 'work', technique: 'drop' }
    ] };
    expect(entryToPlanExercise(e, 'x')).toMatchObject({ sets: 3, weight: 60, repMin: 8, repMax: 10, perSide: true, finisher: { technique: 'drop', sets: 1 } });
  });

  it('pelo treino: pergunta só quando a técnica difere do plano', () => {
    expect(finisherPatch({ sets: 3 }, [set(60, 10), set(60, 10), set(48, 10, 'drop')])).toEqual({ finisher: { technique: 'drop', sets: 1 } });
    expect(finisherPatch({ sets: 3, finisher: { technique: 'drop', sets: 1 } }, [set(60, 10), set(60, 10), set(48, 10, 'drop')])).toBeNull();
    expect(finisherPatch({ sets: 3, finisher: { technique: 'drop', sets: 1 } }, [set(60, 10), set(60, 10), set(60, 10)])).toEqual({ finisher: undefined });
  });

  it('a carga de partida vem da última série normal, não do drop-set do fim', () => {
    const w = workout('2026-11-20', 'Supino', [[10, 60], [10, 60]]);
    w.entries[0]!.sets.push({ reps: 10, weight: 40, kind: 'work', technique: 'drop' });
    const data = sampleData({ workouts: [w] });
    data.settings = { ...data.settings, loadSource: 'last' } as typeof data.settings;
    const start = initialSets(data, 'Supino', 'reps', { sets: 3, reps: 10, weight: 0, finisher: { technique: 'drop', sets: 1 } }, '2026-11-27');
    expect(start.sets.map(s => [s.weight, s.technique])).toEqual([[60, undefined], [60, undefined], [40, 'drop']]);
  });
});

describe('Y11: semana começando no sábado', () => {
  it('o sábado abre a semana; sexta ainda é da semana anterior', () => {
    expect(weekStartOf('2026-12-05', 'sab')).toBe('2026-12-05'); // sábado
    expect(weekStartOf('2026-12-11', 'sab')).toBe('2026-12-05'); // sexta
    expect(weekStartOf('2026-12-06', 'sab')).toBe('2026-12-05'); // domingo
    expect(weekStartOf('2026-12-06', 'dom')).toBe('2026-12-06');
    expect(weekStartOf('2026-12-06', 'seg')).toBe('2026-11-30');
  });
});

describe('Y10: vários equipamentos no filtro', () => {
  it('vale o que usa qualquer um dos marcados', () => {
    const entries = libraryEntries();
    const both = filterLibrary(entries, { group: 'Ombro', equipment: ['Halteres', 'Polia'] });
    expect(both.length).toBeGreaterThan(filterLibrary(entries, { group: 'Ombro', equipment: 'Halteres' }).length);
    expect(both.every(e => e.equipment === 'Halteres' || e.equipment === 'Polia')).toBe(true);
    expect(filterLibrary(entries, { group: 'Ombro', equipment: [] })).toHaveLength(filterLibrary(entries, { group: 'Ombro' }).length);
  });
});

describe('Y5: Início organizável', () => {
  it('o treino de hoje e os destaques mudam de lugar, mas não somem', () => {
    const l = homeLayout.setShown(homeLayout.DEFAULT, 'hoje', false);
    expect(l.hidden).toEqual([]);
    expect(homeLayout.parse(JSON.stringify({ order: ['agua', 'hoje'], hidden: ['hoje', 'epoca', 'agua'] }))).toMatchObject({ hidden: ['agua'] });
    const moved = homeLayout.move(homeLayout.DEFAULT, 'agua', -1);
    expect(homeLayout.visible(moved).slice(-3)).toEqual(['peso', 'agua', 'medidas']); // Y29: água sobe por cima das medidas
  });
});
