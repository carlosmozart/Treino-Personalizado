// KT08: recordes numa passada só, calorias por modalidade, base do volume e limites de saúde.
import { describe, expect, it } from 'vitest';
import { cardioKind, cardioMet } from './calories';
import { waterCard } from './home';
import { tdee, tmbHarrisBenedict, tmbKatchMcArdle, tmbMifflin, waterGoalMl } from './health';
import { emptyAppData, type Workout, type WorkoutEntry } from './model';
import { healthSummary } from './profile-view';
import { e1rm, recordIndex, recordKinds } from './strength';
import { sampleData, workout } from './testing';
import { weightPace } from './weight-pace';
import { cameBefore, compareWithLast, entryVolume, volumeBasis, volumeOptions, workoutCalories, workoutVolume } from './workouts';
import { weeklySets } from './weekly-sets';
import { yearReview } from './year-review';

const at = (w: Workout, hour: string): Workout => ({ ...w, startedAt: `${w.date}T${hour}:00.000Z` });
const cardio = (name: string, minutes: number, km = 0): Workout =>
  ({ id: name, date: '2026-12-01', source: 'app', entries: [{ key: name, name, mode: 'cardio', sets: [], cardio: { minutes, km } }] });

describe('recordes', () => {
  /** Histórico embaralhado, com dois treinos no dia, por tempo, assistido, drop-set e datas fora de ordem. */
  function randomHistory(seed: number, count: number): Workout[] {
    let x = seed;
    const rnd = (n: number) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
    const names = ['Supino Reto', 'Barra Fixa Assistida', 'Prancha', 'Remada'];
    return Array.from({ length: count }, (_, i) => {
      const date = `2026-${String(1 + rnd(4)).padStart(2, '0')}-${String(1 + rnd(28)).padStart(2, '0')}`;
      const entries = names.slice(0, 1 + rnd(4)).map((name): WorkoutEntry => ({
        key: name.toLowerCase(), name, mode: name === 'Prancha' && rnd(2) ? 'time' : 'reps',
        sets: Array.from({ length: 1 + rnd(3) }, () => ({ reps: 1 + rnd(15), weight: rnd(20) * 5, kind: rnd(6) ? 'work' as const : 'warmup' as const, ...(rnd(5) ? {} : { technique: 'drop' as const }) }))
      }));
      return { id: `w${i}`, date, source: 'app' as const, entries, ...(rnd(4) ? { startedAt: `${date}T${String(8 + rnd(12)).padStart(2, '0')}:00:00.000Z` } : {}) };
    });
  }
  it('a passada única dá o mesmo que a conta treino a treino', () => {
    let found = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const all = randomHistory(seed, 40);
      const of = recordIndex(all);
      for (const w of all) for (const e of w.entries) {
        const one = recordKinds(all, w, e);
        found += one.length;
        expect(of(w, e)).toEqual(one);
      }
    }
    expect(found).toBeGreaterThan(80);
  });
  it('o segundo treino do dia compete com o primeiro, em recorde e na comparação', () => {
    const morning = at(workout('2026-12-01', 'Supino', [[8, 60]], 'm'), '10:00');
    const evening = at(workout('2026-12-01', 'Supino', [[8, 50]], 'n'), '20:00');
    const before = workout('2026-11-20', 'Supino', [[8, 40]], 'a');
    const all = [before, morning, evening];
    expect(recordKinds(all, morning, morning.entries[0]!)).toContain('weight');
    expect(recordKinds(all, evening, evening.entries[0]!)).toEqual([]);
    expect(compareWithLast(all, evening, evening.entries[0]!)).toMatchObject({ trend: 'down', before: { weight: 60 } });
    expect(cameBefore({ ...morning, startedAt: undefined as never }, evening)).toBe(false);
  });
  it('corrigir um treino antigo muda os recordes de depois', () => {
    const a = workout('2026-11-01', 'Supino', [[8, 40]], 'a'), b = workout('2026-11-08', 'Supino', [[8, 50]], 'b');
    expect(recordIndex([a, b])(b, b.entries[0]!)).toContain('weight');
    const fixed = workout('2026-11-01', 'Supino', [[8, 60]], 'a');
    expect(recordIndex([fixed, b])(b, b.entries[0]!)).toEqual([]);
  });
  it('exemplos da auditoria', () => {
    expect(e1rm(95, 8)).toBe(120.3);
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(60, 13)).toBeNull();
  });
  it('1.000 treinos: a retrospectiva não refaz a conta do histórico a cada exercício', () => {
    const workouts = Array.from({ length: 1000 }, (_, i) => {
      const date = new Date(Date.UTC(2026, 11, 20 - 2 * i)).toISOString().slice(0, 10);
      return { ...workout(date, 'x', [[8, 40]], `w${i}`), entries: Array.from({ length: 6 }, (_, j) => ({ ...workout(date, `Ex ${j}`, [[8, 40], [8, 40], [8, 40]]).entries[0]! })) };
    }).reverse();
    const start = performance.now();
    yearReview(sampleData({ workouts }), 2026, new Date(2026, 11, 22));
    // antes: ~1.100 ms nesta máquina. O limite folgado só acusa a volta da conta repetida
    expect(performance.now() - start).toBeLessThan(400);
  });
});

describe('volume', () => {
  const entry = (name: string, weight: number, extra: Partial<WorkoutEntry> = {}): WorkoutEntry => ({ ...workout('2026-12-01', name, [[10, weight], [10, weight], [10, weight]]).entries[0]!, ...extra });
  it('total, por lado e com o peso do corpo menos a ajuda', () => {
    expect(entryVolume(entry('Supino', 20))).toBe(600);
    expect(entryVolume(entry('Supino', 20, { perSide: true }))).toBe(1200);
    const d = sampleData({ workouts: [{ id: 'w', date: '2026-12-01', source: 'app', entries: [entry('Barra Fixa Assistida', 30)] }] });
    expect(workoutVolume(d.workouts[0]!, volumeOptions(d))).toBe(0);
    d.settings.volumeBodyweight = true;
    expect(workoutVolume(d.workouts[0]!, volumeOptions(d))).toBe(1500);
  });
  it('diz o que soma e quando o peso do corpo é suposto', () => {
    const d = sampleData({ workouts: [workout('2026-11-01', 'Barra Fixa', [[8, 0]])] });
    expect(volumeBasis(d)).not.toMatch(/peso do corpo/);
    d.settings.volumeBodyweight = true;
    expect(volumeBasis(d)).toContain('Sem pesagens, usa o peso do Perfil');
    d.profile.weighIns = [{ date: '2026-11-15', weight: 82 }];
    expect(volumeBasis(d)).toContain('antes da primeira pesagem (15/11/2026)');
    d.profile.weighIns = [{ date: '2026-10-15', weight: 82 }];
    expect(volumeBasis(d)).not.toContain('primeira pesagem');
  });
  it('a semana das séries começa no dia escolhido', () => {
    // 05/12/2026 é sábado, 06 é domingo e 07 é segunda
    const d = sampleData({ workouts: ['2026-12-05', '2026-12-06', '2026-12-07'].map(x => workout(x, 'Supino Reto (Barra)', [[10, 40]])) });
    const chest = (weekStart: 'seg' | 'dom' | 'sab') => weeklySets({ ...d, settings: { ...d.settings, weekStart } }, new Date(2026, 11, 8, 12)).find(g => g.group === 'Peito')!.sets;
    expect([chest('seg'), chest('dom'), chest('sab')]).toEqual([1, 2, 3]);
  });
});

describe('calorias', () => {
  it('a modalidade sai do nome', () => {
    expect(['Bicicleta Ergométrica', 'Elíptico', 'Escada (StairMaster)', 'Remo (Máquina)', 'Esteira', 'Corrida na rua', 'Caminhada', 'Spinning', 'Pular corda', 'Natação'].map(cardioKind))
      .toEqual(['bicicleta', 'eliptico', 'escada', 'remo', 'esteira', 'corrida', 'caminhada', 'spinning', 'corda', 'outro']);
  });
  it('bicicleta não usa a curva da corrida, e os km do painel não mudam o resultado', () => {
    expect(workoutCalories(cardio('Bicicleta Ergométrica', 30, 10), 80, 90)!.kcal).toBe(272);
    expect(workoutCalories(cardio('Bicicleta Ergométrica', 30), 80, 90)!.kcal).toBe(272);
    // só cardio: não inventa minutos de força
    expect(workoutCalories(cardio('Esteira', 30, 3), 80, 90)).toMatchObject({ measured: true, strengthMinutes: 0 });
  });
  it('a velocidade nunca baixa o gasto', () => {
    let last = 0;
    for (let km = 1; km <= 24; km++) { const met = cardioMet('esteira', 60, km); expect(met).toBeGreaterThanOrEqual(last); last = met; }
  });
  it('descanso zero é respeitado na duração estimada, e o treino misto separa o cardio', () => {
    const lift = workout('2026-12-01', 'Supino', Array.from({ length: 12 }, () => [10, 40] as [number, number]));
    expect(workoutCalories(lift, 80, 0)!.strengthMinutes).toBe(9);
    expect(workoutCalories(lift, 80, 90)!.strengthMinutes).toBe(27);
    const mixed = { ...lift, durationMin: 60, entries: [...lift.entries, ...cardio('Esteira', 20).entries] };
    expect(workoutCalories(mixed, 80, 90)).toMatchObject({ measured: true, strengthMinutes: 40 });
  });
});

describe('saúde', () => {
  it('as três fórmulas do exemplo da auditoria', () => {
    expect(tmbMifflin(80, 180, 30, 'masculino')).toBe(1780);
    expect(tmbHarrisBenedict(80, 180, 30, 'masculino')).toBeCloseTo(1853.6, 1);
    expect(tmbKatchMcArdle(80, 20)).toBeCloseTo(1752.4);
    expect(tdee(1780, 'moderado')).toBe(2759);
  });
  it('o limite que o texto mostra está dentro do ritmo; poucas pesagens não dão ritmo', () => {
    const pts = (kgWeek: number) => [0, 7, 14].map(d => ({ date: `2026-12-${String(1 + d).padStart(2, '0')}`, weight: 100 + (kgWeek * (d - 7)) / 7 }));
    const status = (kgWeek: number, targetWeight: number) => weightPace(pts(kgWeek), '2026-12-16', { startWeight: 100, targetWeight })!.status;
    expect([status(-1, 80), status(-1.1, 80), status(-0.25, 80), status(-0.2, 80)]).toEqual(['no ritmo', 'rápido demais', 'no ritmo', 'devagar']);
    expect([status(0.5, 120), status(0.6, 120), status(0.1, 120)]).toEqual(['no ritmo', 'rápido demais', 'no ritmo']);
    expect(weightPace(pts(-1).slice(1), '2026-12-16')).toBeNull();
  });
  it('a meta de água da pessoa vale no Início; sem ela, a sugestão', () => {
    const d = sampleData();
    expect(waterCard(d, new Date(2026, 11, 1))!.target).toBe(waterGoalMl({ weightKg: 80, activityLevel: d.profile.activityLevel }));
    d.profile.waterGoalMl = 2000;
    expect(waterCard(d, new Date(2026, 11, 1))!.target).toBe(2000);
    expect(waterGoalMl({ weightKg: 80, activityLevel: 'moderado', waterGoalMl: 2 })).toBe(500);
  });
  it('antes dos 20 anos, sem faixa de IMC de adulto; dados ausentes não viram número', () => {
    const p = { ...emptyAppData().profile, weightKg: 60, heightCm: 170, birthdate: '2010-01-01' };
    const young = healthSummary(p, new Date(2026, 11, 1));
    expect(young.bmi).not.toBeNull();
    expect([young.bmiClass, young.ideal]).toEqual([null, null]);
    expect(healthSummary({ ...p, birthdate: '1990-01-01' }, new Date(2026, 11, 1)).bmiClass).not.toBeNull();
    expect(healthSummary({ ...p, birthdate: '' }, new Date(2026, 11, 1)).tmb).toBeNull();
  });
});
