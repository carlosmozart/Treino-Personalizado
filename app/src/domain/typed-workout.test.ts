// Y2: registrar um treino passado digitando.
import { describe, expect, it } from 'vitest';
import { EXERCISE_LIBRARY } from '../data/exercise-library';
import { addTypedWorkout, describeTyped, parseTypedLine, parseTypedWorkout, typedWorkout } from './typed-workout';
import { sampleData } from './testing';
import { emptyAppData } from './model';
import { migrateLegacy } from './legacy/migrate';
import { parseLegacyData } from './legacy/validate';

const pool = { names: [...new Set(Object.values(EXERCISE_LIBRARY).flat())] };
const line = (text: string) => parseTypedLine(text, pool)!;
const sets = (text: string) => line(text).entry!.sets.map(s => [s.reps, s.weight]);

describe('Y2: cada jeito de escrever uma linha', () => {
  it('séries x repetições e a carga, com ou sem kg, @ ou "com"', () => {
    for (const t of ['Supino reto 3x10 60', 'Supino reto 3x10 60kg', 'Supino reto 3 x 10 @ 60', 'Supino reto 3x10 com 60 kg', 'Supino reto 3x10x60', 'supino reto: 3 séries de 10, 60kg']) {
      const l = line(t);
      expect(l.problem, t).toBeUndefined();
      expect(l.entry!.name, t).toBe('Supino Reto (Barra)');
      expect(sets(t), t).toEqual([[10, 60], [10, 60], [10, 60]]);
    }
  });

  it('repetições diferentes e cargas por série; vírgula decimal', () => {
    expect(sets('Supino reto 10/8/6 60/70/80')).toEqual([[10, 60], [8, 70], [6, 80]]);
    expect(sets('Supino reto 3x12-10-8 50')).toEqual([[12, 50], [10, 50], [8, 50]]);
    expect(sets('Rosca direta 3x12 12,5')).toEqual([[12, 12.5], [12, 12.5], [12, 12.5]]);
  });

  it('peso do corpo, por tempo, cardio, aquecimento e por lado', () => {
    expect(line('Barra fixa 3x8').entry).toMatchObject({ mode: 'reps', sets: [{ reps: 8, weight: 0 }, {}, {}] });
    expect(line('Prancha 3x45s').entry).toMatchObject({ mode: 'time', sets: [{ reps: 45 }, { reps: 45 }, { reps: 45 }] });
    expect(line('Prancha 1min').entry).toMatchObject({ mode: 'time', sets: [{ reps: 60 }] });
    expect(line('Esteira 20min 3,5km').entry).toMatchObject({ name: 'Esteira', mode: 'cardio', sets: [], cardio: { minutes: 20, km: 3.5 } });
    expect(line('Esteira 30').entry).toMatchObject({ mode: 'cardio', cardio: { minutes: 30 } });
    expect(line('Supino reto aquecimento 2x15 30').entry!.sets[0]).toMatchObject({ kind: 'warmup', reps: 15, weight: 30 });
    expect(line('Afundo 3x10 por lado 20').entry).toMatchObject({ perSide: true, sets: [{ reps: 10, weight: 20 }, {}, {}] });
  });

  it('nome que não está na biblioteca fica como digitado; a prévia conta o que entendeu', () => {
    expect(line('pulldown esquisito 3x10 40')).toMatchObject({ matched: false, entry: { name: 'Pulldown esquisito' } });
    expect(describeTyped(line('Supino reto 3x10 60').entry!)).toBe('3 × 10 · 60 kg');
    expect(describeTyped(line('Supino reto 10/8/6 60/70/80').entry!)).toBe('10, 8, 6 · 60 a 80 kg');
    expect(describeTyped(line('Barra fixa 3x8').entry!)).toBe('3 × 8 · sem carga');
    expect(describeTyped(line('Esteira 20min 3km').entry!)).toBe('20 min · 3 km');
    expect(describeTyped(line('Prancha 3x45s').entry!)).toBe('3 × 45s · sem carga');
  });

  it('linha que não dá para entender diz o que falta; vazias e # ficam de fora', () => {
    expect(line('Supino reto').problem).toMatch(/séries/);
    expect(line('3x10 60').problem).toMatch(/nome/);
    expect(line('Esteira').problem).toMatch(/minutos/);
    expect(line('Supino reto 3x10 900').problem).toMatch(/fora do normal/);
    expect(parseTypedLine('   ', pool)).toBeNull();
    expect(parseTypedWorkout('# peito\n\nSupino reto 3x10 60\n', pool)).toHaveLength(1);
  });
});

describe('Y2: salvar o treino digitado', () => {
  const text = 'Supino reto aquec 1x15 30\nAgachamento livre 4x8 80kg\nSupino reto 3x10 60\nEsteira 20min';
  const now = new Date(2026, 11, 6, 12);

  it('o mesmo exercício em duas linhas vira um, com o aquecimento na frente; data e duração', () => {
    const w = typedWorkout(parseTypedWorkout(text, pool), { date: '2026-12-04', time: '07:30', minutes: 50, title: 'Peito e perna', id: 'dig-1' })!;
    expect(w.entries.map(e => e.name)).toEqual(['Supino Reto (Barra)', expect.stringMatching(/^Agachamento/), 'Esteira']);
    expect(w.entries[0]!.sets.map(s => s.kind)).toEqual(['warmup', 'work', 'work', 'work']);
    expect(w).toMatchObject({ date: '2026-12-04', durationMin: 50, dayName: 'Peito e perna', source: 'app' });
    expect(new Date(w.startedAt!).getHours()).toBe(7);
    expect(typedWorkout(parseTypedWorkout('Supino reto', pool), { date: '2026-12-04', time: '07:30', minutes: 50, id: 'x' })).toBeNull();
  });

  it('entra no histórico com check-in daquele dia, sem recorde; data futura não entra', () => {
    const w = typedWorkout(parseTypedWorkout(text, pool), { date: '2026-12-04', time: '07:30', minutes: 50, id: 'dig-1' })!;
    const r = addTypedWorkout(sampleData(), w, now);
    expect(r.data.workouts.some(x => x.id === 'dig-1')).toBe(true);
    expect(r.data.checkins['2026-12-04']).toBeDefined();
    expect(r.events.some(e => e.kind === 'record')).toBe(false);
    const future = addTypedWorkout(sampleData(), { ...w, id: 'dig-2', date: '2026-12-07' }, now);
    expect(future.data.workouts.some(x => x.id === 'dig-2')).toBe(false);
  });
});

describe('Y9: ir ao próximo exercício no fim do descanso', () => {
  it('vem ligado para quem começa agora; quem veio do app antigo fica como estava', () => {
    expect(emptyAppData().settings.autoNextExercise).toBe(true);
    expect(migrateLegacy(parseLegacyData({}), new Date()).data.settings.autoNextExercise).toBeUndefined();
  });
});
