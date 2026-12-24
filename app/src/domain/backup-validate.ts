// Conferência completa dos dados de um backup (KT03): o que entra no app precisa abrir em todas as
// telas. Devolve onde está o primeiro defeito, em português, ou null. Campos que versões antigas não
// tinham podem faltar; um campo que existe com o tipo errado é recusado, nunca adivinhado.
import { DAY_KEYS } from './ai-plan';
import { SCHEMA_VERSION } from './model';
import { safeTree } from './legacy/validate';

type Obj = Record<string, unknown>;
type Check = (v: unknown) => boolean;

export const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isStr = (v: unknown): v is string => typeof v === 'string';
/** Número de verdade e de tamanho plausível (cargas, repetições, minutos, passos, XP). */
const num: Check = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9;
const bool: Check = v => typeof v === 'boolean';
const within = (min: number, max: number): Check => v => num(v) && (v as number) >= min && (v as number) <= max;
const list = (check: Check, max = Infinity): Check => v => Array.isArray(v) && v.length <= max && v.every(check);
const map = (check: Check): Check => v => isObj(v) && Object.values(v).every(check);
const oneOf = (...options: unknown[]): Check => v => options.includes(v);
const either = (...checks: Check[]): Check => v => checks.some(c => c(v));
const nullable = (check: Check): Check => v => v === null || check(v);
const day: Check = v => (DAY_KEYS as readonly unknown[]).includes(v);
const moment: Check = v => isStr(v) && !Number.isNaN(Date.parse(v));
const mode = oneOf('reps', 'time', 'cardio');

/** Uma data do calendário: "2026-02-30" tem o formato certo e não existe. */
export function isRealDate(v: unknown): boolean {
  const [, y, m, d] = isStr(v) ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) ?? [] : [];
  if (!y) return false;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d);
}
const dated = (check: Check): Check => v => isObj(v) && Object.entries(v).every(([k, x]) => isRealDate(k) && check(x));

/** O primeiro campo fora do lugar: os de `need` têm de existir; os de `may`, só se vierem. */
function field(v: Obj, need: Record<string, Check>, may: Record<string, Check> = {}): string | null {
  for (const [k, check] of Object.entries(need)) if (!check(v[k])) return k;
  for (const [k, check] of Object.entries(may)) if (v[k] !== undefined && !check(v[k])) return k;
  return null;
}
const shape = (need: Record<string, Check>, may?: Record<string, Check>): Check => v => isObj(v) && field(v, need, may) === null;

const LABELS: Record<string, string> = { sets: 'séries', reps: 'repetições', mode: 'modo', weight: 'carga', name: 'nome', date: 'data', entries: 'exercícios', startedAt: 'início', endedAt: 'fim', durationMin: 'duração' };
const where = (place: string, k: string) => `${place} (${LABELS[k] ?? k})`;

const EXERCISE_NEED = { id: isStr, name: isStr, mode, sets: within(0, 100), reps: within(0, 100_000), weight: num };
const EXERCISE_MAY = {
  minutes: num, km: num, optional: bool, alternatives: list(shape({ name: isStr, mode })),
  repMin: num, repMax: num, increment: num, perSide: bool, sideRestSeconds: num, seconds: num, restSeconds: num,
  superset: isStr, supersetRest: num, tip: isStr, lockWeight: bool, wendler: bool, tm: num, tmSince: isRealDate, repHold: num, warmupSets: within(0, 100),
  finisher: shape({ technique: oneOf('drop', 'restpause'), sets: within(0, 100) }), toFailure: either(oneOf(true, 'all'), list(num)),
  backoff: shape({ percent: num }, { reps: num }), stack: list(num)
};

function planProblem(id: string, plan: unknown): string | null {
  if (!isObj(plan)) return `plano "${id}"`;
  const place = `plano "${isStr(plan.name) ? plan.name : id}"`;
  const wrong = field(plan, { id: v => v === id, name: isStr, days: isObj }, {
    description: isStr, trainingTime: isStr, createdAt: isStr, updatedAt: isStr, progression: oneOf('double', 'linear'),
    rotation: shape({ order: list(either(day, oneOf('rest'))), perWeek: num }, { restartAt: moment, startIndex: within(0, 13) })
  });
  if (wrong) return where(place, wrong);
  for (const key of DAY_KEYS) {
    const d = (plan.days as Obj)[key];
    if (!isObj(d)) return `${place}, ${key} (dia ausente)`;
    const bad = field(d, { name: isStr, exercises: Array.isArray }, { focus: isStr, optional: bool, note: isStr, second: day });
    if (bad) return where(`${place}, ${key}`, bad);
    for (const [i, ex] of (d.exercises as unknown[]).entries()) {
      const k = isObj(ex) ? field(ex, EXERCISE_NEED, EXERCISE_MAY) : 'vazio';
      if (k) return where(`${place}, ${key}, exercício ${i + 1}`, k);
    }
  }
  return null;
}

const SET = shape({ reps: within(0, 1e6), weight: within(-1e5, 1e6), kind: oneOf('work', 'warmup') },
  { failure: bool, amrap: bool, backoff: bool, technique: oneOf('drop', 'restpause'), rpe: num, note: isStr, at: moment });
const ENTRY_NEED = { key: isStr, name: isStr, mode, sets: list(SET, 1000) };
const ENTRY_MAY = { cardio: shape({ minutes: num }, { km: num, level: num }), note: isStr, aggregated: bool, perSide: bool, added: bool, slot: isStr, slotDay: day, slotPlan: isStr };

function workoutProblem(w: unknown, i: number): string | null {
  if (!isObj(w) || !isStr(w.id) || !isRealDate(w.date)) return `treino ${i + 1} (id ou data)`;
  const place = `treino de ${String(w.date)}`;
  const wrong = field(w, { entries: Array.isArray }, {
    startedAt: moment, endedAt: moment, durationMin: num, planId: isStr, dayKey: day, dayName: isStr, source: isStr, importedFrom: isStr,
    deload: bool, light: isStr, form: map(num), skipped: list(isStr), autoFinished: bool,
    heart: shape({ avg: num, max: num, min: num, n: num }, { watchMin: num, origin: isStr }), heartOff: bool
  });
  if (wrong) return where(place, wrong);
  for (const e of w.entries as unknown[]) {
    const k = isObj(e) ? field(e, ENTRY_NEED, ENTRY_MAY) : 'vazio';
    if (k) return where(`${place}, ${isObj(e) && isStr(e.name) ? e.name : 'exercício'}`, k);
  }
  return null;
}

const SETTINGS: Record<string, Check> = {
  ...Object.fromEntries(['restAutoStart', 'restSound', 'restVibrate', 'trainingReminders', 'restBackgroundNotification', 'restBackgroundHintShown',
    'restCountdown', 'keepScreenOn', 'showIllustrations', 'focusMode', 'swipeSets', 'weightButtons', 'autoBackup', 'autoProgression',
    'weighBeforeWorkout', 'autoWarmup', 'volumeWarmup', 'volumeBodyweight', 'dailyForm', 'previewBeforeStart', 'autoNextExercise', 'offerLeftovers',
    'recordTrophies', 'recordHints', 'reduceMotion', 'activitiesKeepStreak', 'protocolEnabled', 'doseReminders', 'doseReminderDetails',
    'deloadSuggest', 'autoHold', 'streakHat', 'snowGlobe', 'compareSets', 'weeklySetsOnHome', 'recaps', 'seasonalColors', 'seasonalInWorkout'].map(k => [k, bool])),
  ...Object.fromEntries(['barWeight', 'warmupRest', 'forgottenMinutes', 'examEveryWeeks', 'newExerciseSets', 'newExerciseReps', 'deloadEvery', 'photoReminderWeeks'].map(k => [k, num])),
  ...Object.fromEntries(['illustrationSize', 'effortScale', 'loadSource', 'textScale', 'weekStart', 'accent', 'theme', 'seasonalTheme'].map(k => [k, isStr])),
  ...Object.fromEntries(['favorites', 'keyLifts', 'availableEquipment', 'prizes'].map(k => [k, list(isStr)])),
  plates: list(num), dumbbells: list(num), barWeights: map(num), exerciseBars: map(isStr), exerciseSteps: map(num), watch: map(bool),
  customExercises: list(shape({ name: isStr, group: isStr }, { equipment: isStr })), aliases: map(list(isStr)),
  warmupRamp: list(shape({ pct: num, reps: num })), weeklySetTargets: map(shape({ min: num, max: num })), deloadWeek: isRealDate
};

const schedule: Check = v => isObj(v) && (within(1, 3650)(v.every) || list(day)(v.weekdays));
const PROTOCOL_ITEM = shape({ id: isStr, name: isStr, dose: num, unit: isStr, schedule }, {
  category: isStr, route: isStr, fromWeek: num, toWeek: num, halfLifeHours: num, timesPerDay: within(0, 100), times: list(isStr), perMl: num,
  stock: shape({ amount: num, unit: isStr, since: isRealDate }, { openedAt: isStr }), note: isStr
});
/** Registros por id: a chave é o próprio id. */
const byId = (need: Record<string, Check>, may?: Record<string, Check>): Check =>
  v => isObj(v) && Object.entries(v).every(([id, x]) => shape({ ...need, id: k => k === id }, may)(x));
// versões de teste da 3.0 gravavam o bônus como "sim"; normalizeAppData completa
const amounts = map(either(num, bool));

/** Cada parte dos dados: o nome que a pessoa lê, se é obrigatória e a conferência. */
const PARTS: [key: string, label: string, required: boolean, check: Check][] = [
  ['activePlanId', 'plano ativo', true, nullable(isStr)],
  ['checkins', 'check-ins', true, dated(shape({ dayKey: nullable(day) }))],
  ['water', 'água', true, dated(num)],
  ['measurements', 'medidas do corpo', false, dated(map(num))],
  ['dayNotes', 'motivos de falta', false, dated(shape({ reason: isStr }, { text: isStr }))],
  ['moves', 'treinos remarcados', false, dated(shape({ planId: isStr, day: nullable(day) }, { from: isRealDate, to: isRealDate }))],
  ['extraDays', 'treinos a mais', false, dated(shape({ planId: isStr, days: list(day) }))],
  ['activities', 'atividades', false, byId({ date: isRealDate, kind: isStr, minutes: num }, { note: isStr })],
  ['protocols', 'protocolo', false, byId({ name: isStr, startDate: isRealDate, items: list(PROTOCOL_ITEM) }, { kind: isStr, weeks: num, endedOn: isRealDate, note: isStr })],
  ['doses', 'doses', false, byId({ date: isRealDate, at: isStr, name: isStr, dose: num, unit: isStr },
    { route: isStr, protocolId: isStr, itemId: isStr, site: isStr, note: isStr, slot: num })],
  ['healthLog', 'diário de saúde', false, byId({ date: isRealDate, kind: isStr }, {
    symptoms: list(isStr), text: isStr, pressure: shape({ sys: num, dia: num }, { pulse: num }), exam: list(shape({ name: isStr, value: num }, { unit: isStr }))
  })],
  ['rpg', 'modo RPG', false, shape({ enabled: bool, theme: isStr, path: Array.isArray, points: map(num) })]
];

const GAMIFICATION: [key: string, label: string, required: boolean, check: Check][] = [
  ['totalXP', 'XP total', true, num], ['baseXP', 'XP inicial', false, num], ['longestStreak', 'maior sequência', true, num],
  ['checkinXP', 'XP dos check-ins', true, map(shape({ amount: num, full: bool }))],
  ['waterBonus', 'bônus de água', true, amounts], ['streakBonuses', 'bônus de sequência', true, amounts], ['challengeBonus', 'desafios', false, map(num)],
  ['achievements', 'conquistas', true, map(isStr)], ['freeMealRewards', 'refeições livres', true, isObj], ['birthdayGreeted', 'aniversários', true, isObj],
  ['nightCheckins', 'check-ins da noite', true, isObj], ['activatedPlans', 'planos ativados', true, isObj], ['bigWeightJump', 'salto de peso', false, bool]
];

const PROFILE_MAY: Record<string, Check> = {
  name: isStr, birthdate: isStr, sex: isStr, activityLevel: isStr, tmbFormula: isStr,
  heightCm: nullable(num), weightKg: nullable(num), targetWeightKg: nullable(num), bodyFatPercent: nullable(num), waterGoalMl: num,
  weightGoal: shape({ startWeight: num, targetWeight: num, startedAt: isRealDate }, { checkpoints: map(isStr) })
};

function partProblem(v: Obj, parts: typeof PARTS): string | null {
  for (const [k, label, required, check] of parts) if (v[k] === undefined ? required : !check(v[k])) return label;
  return null;
}

/** Onde está o primeiro defeito dos dados, ou null se o app consegue usá-los por inteiro. */
export function appDataProblem(v: unknown): string | null {
  if (!isObj(v) || v.schemaVersion !== SCHEMA_VERSION || !safeTree(v)) return 'estrutura do arquivo';
  const { profile, plans, workouts, gamification, settings, sync, meta } = v;
  if (!isObj(profile)) return 'perfil';
  const inProfile = field(profile, {}, PROFILE_MAY);
  if (inProfile) return `perfil (${inProfile})`;
  if (!Array.isArray(profile.weighIns)) return 'pesagens';
  const weighIn = profile.weighIns.findIndex(w => !shape({ date: isRealDate, weight: num })(w));
  if (weighIn >= 0) return `pesagem ${weighIn + 1}`;
  if (!isObj(plans)) return 'planos';
  for (const [id, plan] of Object.entries(plans)) { const p = planProblem(id, plan); if (p) return p; }
  if (!Array.isArray(workouts)) return 'treinos';
  for (const [i, w] of workouts.entries()) { const p = workoutProblem(w, i); if (p) return p; }
  const part = partProblem(v, PARTS);
  if (part) return part;
  if (!isObj(gamification)) return 'XP e conquistas';
  const game = partProblem(gamification, GAMIFICATION);
  if (game) return game;
  if (!isObj(settings)) return 'ajustes';
  const setting = field(settings, { restSeconds: num }, SETTINGS);
  if (setting) return `ajuste "${setting}"`;
  // carimbos: ausentes em backups antigos da 3.0 (completados ao ler)
  if (sync !== undefined && !shape({ changed: map(isStr), deleted: map(isStr) })(sync)) return 'marcas de alteração';
  if (!isObj(meta) || !isObj(meta.hintsSeen)) return 'dicas já vistas';
  if (field(meta, {}, { lastBackupAt: moment, lastSeenVersion: isStr })) return 'data do último backup';
  return null;
}
