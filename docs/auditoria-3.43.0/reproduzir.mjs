// Diagnóstico da 3.43.0. Execute com Node 24.22 e as dependências de app/ instaladas.
// Usa só dados sintéticos em memória. Imprime observações, sem exigir que o defeito continue existindo.
import { registerHooks } from 'node:module';

// O código do app usa imports relativos sem extensão, resolvidos pelo Vite no build.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && !/\.\w+$/.test(specifier) && context.parentURL?.includes('/app/src/')) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  }
});
const domain = name => import('../../app/src/domain/' + name + '.ts');
const { sampleData, workout, planExercise } = await domain('testing');
const { initialSets, startSession, fromPlanExercise, lightenSession, repeatSession } = await domain('session-start');
const { recordKinds, bestE1rm } = await domain('strength');
const { compareWithLast, entryVolume, workoutCalories } = await domain('workouts');
const { deloadSuggestion } = await domain('deload-suggest');
const { wendlerPosition } = await domain('wendler');
const { buildSetup } = await domain('onboarding');
const { trainingDaysPerWeek } = await domain('model');
const { PLAN_TEMPLATES } = await import('../../app/src/data/plan-templates.ts');
const { exportPlan, readPlanFile } = await domain('plan-share');
const { readBackup, buildBackup } = await domain('backup');
const { createAppStore } = await import('../../app/src/store/app-store.ts');
const { yearReview } = await domain('year-review');
const { tmbMifflin, tmbHarrisBenedict, tmbKatchMcArdle, tdee, bmi, waterTargetMl } = await domain('health');

const assisted = 'Barra Fixa Assistida (Gravitron)';
const bench = 'Supino Reto';
const target = { sets: 3, reps: 12, weight: 30, repMin: 8, repMax: 12, increment: 5 };
const stack = [15, 20, 25, 30, 35, 40];
const log = (name, kg, date = '2026-10-01', reps = 12) => workout(date, name, Array(3).fill([reps, kg]));
function propose(workouts, extra = {}, date = '2026-10-15') {
  return initialSets(sampleData({ workouts }), workouts[0].entries[0].name, 'reps', { ...target, ...extra }, date).progression;
}

const original = log(assisted, 30);
const better = log(assisted, 25, '2026-10-08');
const worse = log(assisted, 35, '2026-10-08');
console.log('Ajuda sem e com pilha', propose([original]), propose([original], { stack }));
console.log('Tendência com menos ajuda', compareWithLast([original], better, better.entries[0]));
console.log('Recorde com mais ajuda', recordKinds([original], worse, worse.entries[0]));
const data = sampleData();
const ex = fromPlanExercise(data, planExercise('a', assisted, { weight: 30, stack }), '2026-10-15');
console.log('Ajuda em dia leve', lightenSession({ exercises: [ex] }, 'carga', data.settings).exercises[0].sets[0]);
const history = [30, 25, 20].map((kg, i) => {
  const date = '2026-12-' + ['01', '08', '15'][i];
  const w = log(assisted, kg, date);
  w.entries.push(log('Paralela Assistida', kg, date).entries[0]);
  return w;
});
console.log('Deload com menos ajuda', deloadSuggestion(sampleData({ workouts: history }), new Date(2026, 11, 22)));
console.log('Supino após dia leve', propose([log(bench, 40, undefined, 10), { ...log(bench, 35, '2026-10-12', 10), light: 'carga' }]));
const drop = log(bench, 40);
drop.entries[0].sets.push({ reps: 10, weight: 32, kind: 'work', technique: 'drop' });
console.log('3 normais + 1 drop', propose([drop], { sets: 4, finisher: { technique: 'drop', sets: 1 } }));
console.log('Drop ao repetir', repeatSession(data, drop, new Date(2026, 9, 15), 'r').exercises[0].sets.at(-1));
console.log('Limite da pilha', propose([log(bench, 40)], { stack }));
for (const [name, kg] of [['Barra Fixa', 0], [assisted, 30], [bench, 40]]) {
  const w = log(name, kg);
  w.entries[0].sets[0].rpe = 10;
  console.log('RPE 10', name, propose([w]));
  delete w.entries[0].sets[0].rpe;
  w.entries[0].aggregated = true;
  console.log('Agregado', name, propose([w]));
}
const timed = log('Prancha', 10, undefined, 30).entries[0];
timed.mode = 'time';
console.log('Isometria 3 × 30 s com 10 kg', entryVolume(timed));
timed.sets = [{ kind: 'work', reps: 10, weight: 10 }];
console.log('Isometria de 10 s', bestE1rm(timed));
const easy = log('Rosca', 6);
easy.entries[0].sets.forEach(s => { s.rpe = 7; });
console.log('Retorno após 82 dias', propose([easy], { increment: undefined }, '2026-12-22'));
console.log('Redução', propose(['01', '05', '09'].map(d => log('Rosca', 6, '2026-10-' + d, 7)), { increment: undefined }));
// KT07: o ciclo agora pertence a uma posição do plano
const cycleEx = { id: 'a', name: bench, mode: 'reps', sets: 3, reps: 5, weight: 0, tm: 100, tmSince: '2026-09-01', optional: false, alternatives: [] };
const cyclePlan = { id: 'p1', days: Object.fromEntries(['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'].map(k => [k, { exercises: k === 'SEG' ? [cycleEx] : [] }])) };
const cycleLog = { ...log(bench, 30), planId: 'p1', dayKey: 'SEG' };
console.log('Ciclo 5/3/1 após treino da posição', wendlerPosition([cycleLog], cyclePlan, 'SEG', cycleEx, '2026-10-15'));
console.log('Ciclo 5/3/1 após deload externo', wendlerPosition([{ ...cycleLog, deload: true }], cyclePlan, 'SEG', cycleEx, '2026-10-15'));

let different = 0, total = 0;
for (const place of ['casa', 'academia']) for (const level of ['iniciante', 'intermediario', 'avancado']) {
  for (const goal of ['massa', 'forca', 'saude', 'emagrecer']) for (let days = 2; days <= 6; days++) {
    const plan = buildSetup({ goal, level, place, days, schedule: 'fixo' }, '2026-10-01', 'p1');
    total++;
    if (trainingDaysPerWeek(plan) !== days) different++;
  }
}
console.log('Frequência fixa divergente', different, total);
const seed = PLAN_TEMPLATES.find(t => t.name === 'PPL do app original').build('2026-10-01', 'p1');
console.log('Carga inicial do PPL original', seed.days.SEG.exercises[0].weight);
const shared = sampleData().plans.p1;
Object.assign(shared.days.SEG.exercises[0], { tm: 100, tmSince: '2026-09-01', stack });
const file = exportPlan(shared, false);
const imported = readPlanFile(JSON.stringify(file), '2026-10-05', prefix => prefix + '1');
if (imported.plan) {
  const first = imported.plan.days.SEG.exercises[0];
  console.log('Compartilhado sem cargas', first.weight, first.tm, first.stack, fromPlanExercise(data, first, '2026-10-05').sets.map(s => s.weight));
}
console.log('Bicicleta', workoutCalories({ entries: [{ mode: 'cardio', name: 'Bicicleta', cardio: { km: 10, minutes: 30 } }] }, 80, 90));
console.log('Saúde', tmbMifflin(80, 180, 30, 'masculino'), tmbHarrisBenedict(80, 180, 30, 'masculino'),
  tmbKatchMcArdle(80, 20), tdee(1780, 'moderado'), bmi(80, 180), waterTargetMl(80, 'moderado'));

const odd = sampleData();
odd.plans.p1.days.QUA = {};
const rb = await readBackup(JSON.stringify(buildBackup(odd, '3.43.0')));
console.log('Backup incompleto', rb.kind);
if (rb.kind === 'ok') {
  try { startSession(rb.data, 'p1', 'QUA', new Date(2026, 9, 7), 'a'); }
  catch (e) { console.log('Abrir quarta-feira', e.message); }
}

let draft = null, fail = false;
const store = createAppStore({
  load: async () => ({ kind: 'fresh', data: sampleData() }),
  repo: {
    loadSession: async () => draft,
    saveSession: async s => { draft = s; },
    saveData: async () => { if (fail) throw new Error('Falha simulada'); },
    // KT01: a conclusão grava os dados e apaga o rascunho juntos
    finishSession: async () => { if (fail) throw new Error('Falha simulada'); draft = null; }
  },
  now: () => new Date(2026, 9, 7, 10),
  makeId: () => 'treino'
});
const st = store.getState();
await st.init();
st.startWorkout('p1', 'QUA');
st.updateSession(s => {
  const next = structuredClone(s);
  next.exercises[0].sets[0].done = true;
  return next;
});
await st.flush();
fail = true;
console.log('Rascunho antes', !!draft, 'retorno', await st.finishWorkout());
await st.flush();
console.log('Rascunho depois', !!draft, 'erro', store.getState().finishError ?? store.getState().saveError);

for (const count of [100, 300, 1000]) {
  const workouts = Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(2026, 11, 20 - 2 * i)).toISOString().slice(0, 10);
    const entries = Array.from({ length: 6 }, (_, j) => log(bench + j, 40, date).entries[0]);
    return { ...log(bench, 40, date), entries };
  }).reverse();
  const d = sampleData({ workouts });
  const times = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    yearReview(d, 2026, new Date(2026, 11, 22));
    times.push(Math.round(performance.now() - start));
  }
  console.log('Retrospectiva 2026', count, 'treinos, ms', times, 'mediana', times.sort((a, b) => a - b)[1]);
}
