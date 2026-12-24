// Y27 a Y31: registrar pelo calendário, nota do treino, medidas no Início, principais e copiar exercício.
import { describe, expect, it } from 'vitest';
import { copyName } from '../features/plan/LibrarySheet';
import { fitsEquipment, libraryEntries } from '../data/exercise-library';
import { addCustomExercise } from './actions';
import { homeLayout } from './home-layout';
import { MAX_KEY_LIFTS, splitKeyLifts, toggleKeyLift } from './key-lifts';
import { exportPlan, readPlanFile } from './plan-share';
import { sampleData, samplePlan } from './testing';

describe('Y28: observação do treino no plano', () => {
  it('vai e volta no arquivo do plano; vazia não entra', () => {
    const plan = samplePlan();
    plan.days.SEG = { ...plan.days.SEG, note: '  Descanso rigoroso.\nSe faltar tempo, tire a última série.  ' };
    const back = readPlanFile(JSON.stringify(exportPlan(plan, false, true)), '2026-12-09', p => `${p}-${Math.random()}`);
    expect('plan' in back && back.plan.days.SEG.note).toBe('Descanso rigoroso.\nSe faltar tempo, tire a última série.');
    expect('plan' in back && 'note' in back.plan.days.TER).toBe(false);
  });
});

describe('Y29: medidas no Início', () => {
  it('cartão novo entra depois do Peso para quem já tinha organizado o Início', () => {
    const saved = JSON.stringify({ order: ['peso', 'hoje', 'semana'], hidden: ['agua'] });
    const order = homeLayout.parse(saved).order;
    expect(order.indexOf('medidas')).toBe(order.indexOf('peso') + 1);
  });
});

describe('Y30: exercícios principais', () => {
  it('fixa e solta; com 8, o nono não entra; os fixados vêm na ordem em que foram fixados', () => {
    let data = sampleData();
    for (const k of ['supino', 'remada', 'agachamento']) data = toggleKeyLift(data, k, new Date()).data;
    expect(data.settings.keyLifts).toEqual(['supino', 'remada', 'agachamento']);
    data = toggleKeyLift(data, 'remada', new Date()).data;
    expect(data.settings.keyLifts).toEqual(['supino', 'agachamento']);
    for (let i = 0; i < 10; i++) data = toggleKeyLift(data, `ex${i}`, new Date()).data;
    expect(data.settings.keyLifts).toHaveLength(MAX_KEY_LIFTS);
    const list = [{ key: 'remada' }, { key: 'agachamento' }, { key: 'supino' }, { key: 'velho' }];
    expect(splitKeyLifts(list, ['supino', 'agachamento', 'sumiu'])).toEqual({ pinned: [{ key: 'supino' }, { key: 'agachamento' }], rest: [{ key: 'remada' }, { key: 'velho' }] });
  });
});

describe('Y31: copiar exercício', () => {
  it('sugere o primeiro nome livre', () => {
    expect(copyName('Supino Reto (Barra)')).toBe('Supino Reto (Barra) 2');
    expect(copyName('Meu Supino', [{ name: 'Meu Supino', group: 'Peito' }, { name: 'Meu Supino 2', group: 'Peito' }])).toBe('Meu Supino 3');
    expect(copyName('Meu Supino 2', [{ name: 'Meu Supino 2', group: 'Peito' }])).toBe('Meu Supino 3');
  });

  it('a cópia guarda o equipamento do original, também para o filtro do equipamento que a pessoa tem', () => {
    const r = addCustomExercise(sampleData(), { name: 'Supino Pegada Aberta', group: 'Peito', equipment: 'Barra' }, new Date(), ['Peito'], () => false);
    const custom = r.data.settings.customExercises!;
    expect(custom).toEqual([{ name: 'Supino Pegada Aberta', group: 'Peito', equipment: 'Barra' }]);
    expect(libraryEntries(custom).find(e => e.custom)).toMatchObject({ equipment: 'Barra' });
    expect(fitsEquipment('Supino Pegada Aberta', ['Halteres'], custom)).toBe(false);
    expect(fitsEquipment('Supino Pegada Aberta', ['Barra'], custom)).toBe(true);
  });
});
