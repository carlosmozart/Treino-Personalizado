// Dados inventados com todas as categorias e os casos difíceis, para comparar o IndexedDB e o Room (só testes).
import type { AppData } from '../domain/model';
import { planExercise, sampleData, samplePlan } from '../domain/testing';

export function richData(): AppData {
  const data = sampleData();
  const plan = samplePlan(day => day === 'SEG' ? [
    planExercise('e1', 'Supino Reto', { weight: 42.5, repMin: 8, repMax: 12, restSeconds: 0, superset: 'a', supersetRest: 15, toFailure: [1, 3], tip: '' }),
    // o mesmo exercício e o mesmo id duas vezes no dia
    planExercise('e1', 'Supino Reto', { sets: 1, lockWeight: true, finisher: { technique: 'drop', sets: 1 }, backoff: { percent: 80, reps: 12 } }),
    planExercise('e2', 'Barra Fixa Assistida', { weight: 25, stack: [5, 12.5, 25], alternatives: [{ name: 'Puxada Frente', mode: 'reps' }, { name: 'Prancha', mode: 'time' }] }),
    planExercise('e3', 'Prancha', { mode: 'time', seconds: 45, weight: 0 }),
    planExercise('e4', 'Agachamento', { wendler: true, tm: 102.5, tmSince: '2026-09-01', perSide: false, increment: 1.25 }),
    planExercise('e5', 'Bicicleta', { mode: 'cardio', minutes: 20, km: 7.35 })
  ] : [planExercise(`x-${day}`, 'Remada Curvada')]);
  plan.days.TER = { ...plan.days.TER, note: 'linha 1\nlinha 2 "aspas"', second: 'QUA', optional: true };
  const other = { ...samplePlan(), id: 'p2', name: 'Rotação', progression: 'linear' as const, rotation: { order: ['SEG', 'rest', 'TER'] as ['SEG', 'rest', 'TER'], perWeek: 0, startIndex: 0 } };
  data.plans = { p2: other, p1: plan };
  data.workouts = [
    { id: 'w-antigo', date: '2026-09-30', source: 'migrated', entries: [{ key: 'supino reto', name: 'Supino Reto', mode: 'reps', aggregated: true, sets: [{ reps: 10, weight: 40, kind: 'work' }] }] },
    {
      id: 'w-lb', date: '2026-10-01', startedAt: '2026-10-01T10:00:00.000Z', endedAt: '2026-10-01T11:00:00.000Z', durationMin: 60, source: 'import', importedFrom: 'strong',
      // 95 lb: não cabe em gramas inteiras
      entries: [{ key: 'supino reto', name: 'Supino Reto', mode: 'reps', sets: [{ reps: 5, weight: 95 * 0.45359237, kind: 'work' }, { reps: 5, weight: 43.09127515, kind: 'work' }] }]
    },
    {
      id: 'w-cheio', date: '2026-10-05', startedAt: '2026-10-05T09:00:00.000Z', endedAt: '2026-10-05T10:02:30.000Z', durationMin: 62.5, planId: 'apagado', dayKey: 'SEG', dayName: 'Treino SEG',
      source: 'app', deload: true, light: 'carga', form: { sono: 3, dor: 5 }, skipped: ['Panturrilha'], autoFinished: true, heart: { avg: 120, max: 160, min: 70, n: 44, origin: 'exemplo.relogio' },
      entries: [
        { key: 'supino reto', name: 'Supino Reto', mode: 'reps', slot: 'e1', perSide: true, note: '', sets: [
          { reps: 10, weight: 20, kind: 'warmup' }, { reps: 8, weight: 42.5, kind: 'work', rpe: 8.5, note: 'pegada 💪', at: '2026-10-05T09:05:00.000Z' },
          { reps: 6, weight: 30, kind: 'work', technique: 'drop', failure: true, amrap: true, backoff: true }] },
        { key: 'supino reto', name: 'Supino reto', mode: 'reps', added: true, sets: [{ reps: 0, weight: 0, kind: 'work' }] },
        { key: 'barra fixa assistida', name: 'Barra Fixa Assistida', mode: 'reps', slot: 'e2', slotDay: 'QUA', slotPlan: 'p2', sets: [{ reps: 8, weight: 25, kind: 'work' }] },
        { key: 'prancha', name: 'Prancha', mode: 'time', sets: [{ reps: 45, weight: 0, kind: 'work' }] },
        { key: 'bicicleta', name: 'Bicicleta', mode: 'cardio', sets: [], cardio: { minutes: 20, km: 7.35, level: 0 } }
      ]
    },
    // dois no mesmo dia, um sem horário
    { id: 'w-noite', date: '2026-10-05', source: 'app', heartOff: true, entries: [] }
  ];
  data.profile = {
    ...data.profile, name: 'Pessoa Exemplo', birthdate: '1990-02-28', heightCm: 170, weightKg: 0, waterGoalMl: 0,
    weighIns: [{ date: '2026-10-01', weight: 80.15 }, { date: '2026-10-01', weight: 80.2 }, { date: '2026-10-08', weight: 79.9 }]
  };
  data.checkins = { '2026-10-05': { dayKey: 'SEG' }, '2026-10-06': { dayKey: null } };
  data.water = { '2026-10-05': 0, '2026-10-06': 1500 };
  data.measurements = { '2026-10-05': { cintura: 80.5 }, '2026-10-06': {} };
  data.dayNotes = { '2026-10-07': { reason: 'doente', text: '' } };
  data.activities = { a1: { id: 'a1', date: '2026-10-07', kind: 'corrida', minutes: 30 } };
  data.protocols = { pr1: { id: 'pr1', name: 'Exemplo', kind: 'tratamento', startDate: '2026-10-01', items: [{ id: 'i1', name: 'Item', category: 'medicamento', route: 'oral', dose: 0.5, unit: 'mg', schedule: { every: 7 }, times: ['08:00', ''] }] } };
  data.doses = { d1: { id: 'd1', date: '2026-10-01', at: '2026-10-01T08:00:00.000Z', name: 'Item', dose: 0.5, unit: 'mg', route: 'oral', protocolId: 'pr1', itemId: 'i1', slot: 0 } };
  data.healthLog = { h1: { id: 'h1', date: '2026-10-02', kind: 'pressao', pressure: { sys: 120, dia: 80 } } };
  data.moves = { '2026-10-08': { planId: 'p1', day: null, to: '2026-10-09' } };
  data.extraDays = { '2026-10-09': { planId: 'p2', days: ['SEG', 'TER'] } };
  data.rpg = { enabled: false, theme: 'classico', path: [], points: {} };
  data.gamification = {
    ...data.gamification, totalXP: 175, baseXP: 100, longestStreak: 2, checkinXP: { '2026-10-05': { amount: 50, full: true } }, waterBonus: { '2026-10-06': 0 },
    streakBonuses: { '3:2026-10-05': 25 }, challengeBonus: { '2026-10:treinos': 0 }, freeMealRewards: { '2026-10-04': true }, achievements: { primeiro: '2026-10-05' },
    birthdayGreeted: { '2026': true }, nightCheckins: { '2026-10-05': true }, activatedPlans: { p1: true }
  };
  data.settings = { ...data.settings, exerciseSteps: { 'supino reto': 1.25 }, plates: [], watch: {} };
  data.sync = { changed: { 'workout:w-cheio': '2026-10-05T10:02:30.000Z' }, deleted: { 'workout:x': '2026-10-01T00:00:00.000Z' } };
  data.meta = { hintsSeen: { inicio: true }, lastSeenVersion: '3.43.0' };
  // de uma versão mais nova: não pode sumir
  Object.assign(data, { futuro: { lista: [1, null, 'x'], vazio: {} } });
  Object.assign(data.workouts[2]!, { futuro: null });
  Object.assign(data.workouts[2]!.entries[0]!.sets[1]!, { futuro: { a: 1.5 } });
  Object.assign(data.plans.p1!.days.SEG.exercises[0]!, { futuro: [true] });
  return data;
}
