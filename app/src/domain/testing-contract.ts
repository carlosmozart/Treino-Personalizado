// KT14: lê os casos de tests/contratos/treino e os roda no motor em TypeScript. O ContractTest do Kotlin
// lê os mesmos arquivos. Só para testes: não é importado pelo app. O formato está no README da pasta.
import { DAY_KEYS, type DayKey } from './ai-plan';
import { addDays, fromDateKey, toDateKey, weekdayName, weekStartOf, type WeekStart } from './dates';
import { deloadSuggestion } from './deload-suggest';
import { writeSet } from './engine-compare';
import { bmi, bmiApplies, classifyBmi, idealWeightRange, tdee, tmbHarrisBenedict, tmbKatchMcArdle, tmbMifflin, waterGoalMl, type ActivityLevel, type Sex } from './health';
import type { AppData, DailyForm, ExerciseMode, LightKind, PlanDay, PlanExercise, Settings, Workout, WorkoutEntry } from './model';
import type { Decision } from './progression';
import { queryAnswers } from './query-compare';
import { lightenSession, startSession } from './session';
import { RPG_CLASSES } from '../data/rpg-classes';
import { runRewards, type RewardAction, type RewardAnswer } from './rewards-compare';
import { runPlans, type PlanAction, type PlanAnswer } from './plan-compare';
import type { RotationSlot } from './rotation';
import { runSession, type Action, type SessionAnswer } from './session-compare';
import type { SessionExercise, SessionSet } from './session-types';
import { bestE1rm, e1rmRange, recordKinds } from './strength';
import { planExercise, sampleData, samplePlan } from './testing';
import { normalizeExerciseName } from './text';
import { weightPace } from './weight-pace';
import { bestSet, bodyWeightAt, compareWithLast, entryVolume, workoutCalories } from './workouts';

type PlanInput = Partial<PlanExercise> & { name: string };
interface EntryInput { exercise?: string; mode?: ExerciseMode; sets: string[]; slot?: string; perSide?: true; aggregated?: true; cardio?: { minutes: number; km: number; level?: number }; added?: true; slotDay?: DayKey }
interface WorkoutInput extends Partial<EntryInput> { date: string; at?: string; end?: string; day?: DayKey; light?: LightKind; deload?: true; form?: DailyForm; durationMin?: number; plan?: string; dayName?: string; entries?: EntryInput[] }
interface DecisionOut { kind: string; weight: number; reps: number; code: string; text: string; pause?: { days: number; up?: number; down?: number } }
interface Opened { sets: string[]; decision: DecisionOut | null }
interface Step { on: string; do: string; open: string; stack?: number[] }

/** O plano só com os nomes dos exercícios; o resto do estado, no formato do app. */
interface RewardPlan { id: string; days: Partial<Record<DayKey, string[]>>; names?: Partial<Record<DayKey, string>>; focus?: Partial<Record<DayKey, string>>; optional?: DayKey[]; rotation?: { order: RotationSlot[]; perWeek: number; restartAt?: string; startIndex?: number } }
type RewardState = Partial<Omit<Pick<AppData, 'checkins' | 'moves' | 'dayNotes' | 'extraDays' | 'water' | 'rpg'>, never>> & { gamification?: Partial<AppData['gamification']>; activities?: string[]; name?: string; birthdate?: string; weightKg?: number; waterGoalMl?: number; goal?: [number, number]; weighIns?: string[] };
interface RewardsInput { plans?: RewardPlan[]; active?: string | null; state?: RewardState }
/** Um plano inteiro: `about` traz o que o dia tem além dos exercícios. */
interface PlanSheet { id: string; name?: string; linear?: true; days: Partial<Record<DayKey, PlanInput[]>>; about?: Partial<Record<DayKey, Partial<Omit<PlanDay, 'exercises'>>>>; rotation?: RewardPlan['rotation'] }
interface Base { id: string; schema: number; why?: string; settings?: Partial<Settings>; timeZone?: string }
interface PlanCase extends Base { exercise?: PlanInput; plan?: { days: Partial<Record<DayKey, PlanInput[]>> }; open?: { day: DayKey; id: string }; linear?: true }
export type ContractCase =
  | PlanCase & { kind: 'abertura'; today: string; light?: LightKind; history: WorkoutInput[]; expected: Opened }
  | PlanCase & { kind: 'simulacao'; history?: WorkoutInput[]; steps: Step[]; expected?: undefined }
  | Base & { kind: 'medidas'; exercise: { name: string }; bodyWeight?: number; history: WorkoutInput[]; expected: { volume: number; best: string | null; oneRepMax: number | null; records: string[]; trend: string | null } }
  | Base & { kind: 'saude'; body: { weightKg: number; heightCm: number; age: number; sex: Sex; activity: ActivityLevel; fatPercent?: number; waterMl?: number }; expected: unknown }
  | Base & { kind: 'calorias'; bodyWeight: number; restSeconds: number; workout: WorkoutInput; expected: unknown }
  | Base & { kind: 'ritmo'; today: string; goal: [number, number] | null; weighIns: string[]; expected: unknown }
  | Base & { kind: 'faixa'; weight: number; reps: number; expected: unknown }
  | Base & { kind: 'consulta'; now: string; what?: string; body?: { weightKg?: number; sex?: Sex; goal?: [number, number]; weighIns?: string[] }; checkins?: string[]; history: WorkoutInput[]; expected: unknown }
  | Base & { kind: 'sessao'; now: string; days: Partial<Record<DayKey, PlanInput[]>>; names?: Partial<Record<DayKey, string>>; other?: Partial<Record<DayKey, PlanInput[]>>; linear?: true; start?: { free?: true; day?: DayKey; past?: { date: string; time: string; minutes: number } }; history?: WorkoutInput[]; do: Action[]; expected: Partial<SessionAnswer> }
  | Base & RewardsInput & { kind: 'recompensas'; now: string; from?: string; history?: WorkoutInput[]; do: RewardAction[]; expected: Partial<RewardAnswer> }
  | Base & { kind: 'planos'; now: string; plans: PlanSheet[]; open?: string; history?: WorkoutInput[]; do: PlanAction[]; expected: Partial<PlanAnswer> }
  | Base & { kind: 'datas'; instant: string; timeZone: string; weekStart: WeekStart; plus: number; expected: { key: string; later: string; week: string; weekday: string } }
  | Base & { kind: 'deload'; today: string; history: WorkoutInput[]; expected: { reason: string; week: string; text: string } | null };

const FLAGS: Record<string, Partial<SessionSet>> = {
  aq: { kind: 'warmup' }, drop: { technique: 'drop' }, pausa: { technique: 'restpause' }, backoff: { backoff: true },
  falha: { failure: true }, plano: { failure: true, amrap: true }, auto: { auto: true }
};

/** "3*12x40 rpe10" → três séries de 12 com 40 kg e RPE 10. */
export function readSets(lines: readonly string[]): SessionSet[] {
  return lines.flatMap(line => {
    const m = /^(?:(\d+)\*)?(\d+)x(\d+(?:\.\d+)?)((?: \S+)*)$/.exec(line);
    if (!m) throw new Error(`série "${line}"`);
    const set: SessionSet = { reps: Number(m[2]), weight: Number(m[3]), kind: 'work', done: false };
    for (const flag of m[4]!.split(' ').filter(Boolean)) {
      const rpe = /^rpe(\d+(?:\.\d+)?)$/.exec(flag);
      if (rpe) set.rpe = Number(rpe[1]);
      else if (FLAGS[flag]) Object.assign(set, FLAGS[flag]);
      else throw new Error(`marca "${flag}"`);
    }
    return Array.from({ length: Number(m[1] ?? 1) }, () => ({ ...set }));
  });
}

function entryOf(e: EntryInput, name: string): WorkoutEntry {
  const own = e.exercise ?? name;
  return {
    key: normalizeExerciseName(own), name: own, mode: e.mode ?? 'reps', sets: readSets(e.sets).map(({ done: _done, auto: _auto, ...s }) => s),
    ...(e.slot ? { slot: e.slot } : {}), ...(e.perSide ? { perSide: true } : {}), ...(e.aggregated ? { aggregated: true } : {}), ...(e.cardio ? { cardio: e.cardio } : {}), ...(e.added ? { added: true } : {}), ...(e.slotDay ? { slotDay: e.slotDay } : {})
  };
}

const workoutsOf = (history: readonly WorkoutInput[], name: string): Workout[] => history.map((w, i) => ({
  id: `w${String(i).padStart(3, '0')}`, date: w.date, source: 'app', planId: w.plan ?? 'p1', ...(w.day ? { dayKey: w.day } : {}), ...(w.at ? { startedAt: w.at } : {}), ...(w.end ? { endedAt: w.end } : {}),
  ...(w.light ? { light: w.light } : {}), ...(w.deload ? { deload: true } : {}), ...(w.form ? { form: w.form } : {}), ...(w.durationMin ? { durationMin: w.durationMin } : {}), ...(w.dayName ? { dayName: w.dayName } : {}),
  entries: (w.entries ?? [w as EntryInput]).map(e => entryOf(e, name))
}));

export function dataOf(c: PlanCase, history: readonly WorkoutInput[]): { data: AppData; day: DayKey; index: number; name: string } {
  const days = c.plan?.days ?? { SEG: [c.exercise!] };
  const plan = samplePlan(() => []);
  for (const key of DAY_KEYS) plan.days[key].exercises = (days[key] ?? []).map((ex, i) => planExercise(ex.id ?? `${key}-${i}`, ex.name, ex));
  if (c.linear) plan.progression = 'linear';
  const day = c.open?.day ?? 'SEG';
  const index = c.open ? plan.days[day].exercises.findIndex(e => e.id === c.open!.id) : 0;
  const name = plan.days[day].exercises[index]!.name;
  const data = sampleData({ plans: { p1: plan }, workouts: workoutsOf(history, name) });
  data.settings = { ...data.settings, ...c.settings };
  return { data, day, index, name };
}

function openAt(data: AppData, day: DayKey, index: number, date: string, light?: LightKind): { ex: SessionExercise; decision: DecisionOut | null } {
  const session = startSession(data, 'p1', day, fromDateKey(date), 's')!;
  const ex = (light ? lightenSession(session, light, data.settings) : session).exercises[index]!;
  // com o `suggestProgression` trocado no teste, a sugestão traz o código; o ciclo 5/3/1 não passa por ele
  const p = ex.progression as (Partial<Decision> & { kind: string; weight: number; reps: number; reason: string }) | undefined;
  if (!p) return { ex, decision: null };
  const cycle = data.plans.p1!.days[day].exercises[index]!.tm ? 'CYCLE' : 'CYCLE_WITHOUT_MAX';
  return { ex, decision: { kind: p.kind, weight: p.weight, reps: p.reps, code: p.code ?? cycle, text: p.reason, ...(p.pause ? { pause: p.pause } : {}) } };
}

/** O que a pessoa faz com as séries abertas, numa simulação. */
function perform(sets: readonly SessionSet[], how: string, max: number, min: number): SessionSet[] {
  const work = sets.filter(s => s.kind === 'work');
  const last = work.length - 1;
  const reps: Record<string, (i: number) => number> = { topo: () => max, quase: i => (i === last ? max - 1 : max), base: () => min, abaixo: i => (i === last ? min - 1 : min) };
  const rule = reps[how];
  if (!rule) throw new Error(`conduta "${how}"`);
  return work.map((s, i) => ({ ...s, reps: rule(i), done: true }));
}

function simulate(c: Extract<ContractCase, { kind: 'simulacao' }>): string[] {
  const made: WorkoutInput[] = [...(c.history ?? [])];
  let exercise = c.exercise!;
  return c.steps.map(step => {
    if (step.stack) exercise = { ...exercise, stack: step.stack };
    const { data, day, index } = dataOf({ ...c, exercise }, made);
    const [how, light] = step.do.split(' ') as [string, LightKind | undefined];
    const { ex, decision } = openAt(data, day, index, step.on, light);
    const top = data.plans.p1!.days[day].exercises[index]!;
    made.push({ date: step.on, sets: perform(ex.sets, how, top.repMax ?? top.reps, top.repMin ?? top.reps).map(writeSet), ...(light ? { light } : {}) });
    return `${ex.sets.filter(s => s.kind === 'work').length}*${writeSet(ex.sets.at(-1)!)} ${decision?.code ?? '-'}`;
  });
}

const weighInsOf = (list: readonly string[]) => list.map(w => ({ date: w.slice(0, 10), weight: Number(w.slice(11)) }));

/** Um plano (e, se o caso pede, outro) e o roteiro do treino. O esperado traz só as partes que o caso confere. */
function session(c: Extract<ContractCase, { kind: 'sessao' }>): unknown {
  const planOf = (days: Partial<Record<DayKey, PlanInput[]>>, id: string) => {
    const plan = { ...samplePlan(() => []), id };
    for (const key of DAY_KEYS) plan.days[key] = { ...plan.days[key], name: c.names?.[key] ?? plan.days[key].name, exercises: (days[key] ?? []).map((ex, i) => planExercise(ex.id ?? `${key}-${i}`, ex.name, ex)) };
    if (c.linear) plan.progression = 'linear';
    return plan;
  };
  const data = sampleData({ plans: { p1: planOf(c.days, 'p1'), ...(c.other ? { p2: planOf(c.other, 'p2') } : {}) }, workouts: workoutsOf(c.history ?? [], '') });
  data.settings = { ...data.settings, ...c.settings };
  const { day = 'SEG', ...start } = c.start ?? {};
  const all = runSession(data, { plan: 'p1', day, now: Date.parse(c.now), actions: c.do, ...start }, text => readSets([text])[0]!);
  if (!all || !c.expected) return all;
  return Object.fromEntries(Object.keys(c.expected).map(k => [k, all[k as keyof SessionAnswer]]));
}

const two = (n: number) => String(n).padStart(2, '0');

/** Todas as consultas, ou só a que o caso pede. */
function query(c: Extract<ContractCase, { kind: 'consulta' }>): unknown {
  const data = sampleData({ workouts: workoutsOf(c.history, '') }), { weightKg = null, sex = '', goal, weighIns = [] } = c.body ?? {};
  data.settings = { ...data.settings, ...c.settings };
  data.checkins = Object.fromEntries((c.checkins ?? []).map(d => [d, d])) as unknown as AppData['checkins'];
  data.profile = { ...data.profile, weightKg, sex, weighIns: weighInsOf(weighIns), ...(goal ? { weightGoal: { startWeight: goal[0], targetWeight: goal[1], startedAt: '2026-01-01' } } : {}) };
  const all = queryAnswers(data, new Date(c.now));
  if (c.what && !(c.what in all)) throw new Error(`consulta "${c.what}"`);
  return c.what ? all[c.what] : all;
}

/** Calendário e recompensas: o estado de partida e o roteiro. O esperado traz só as partes que o caso confere. */
function rewards(c: Extract<ContractCase, { kind: 'recompensas' }>): unknown {
  const s = c.state ?? {}, base = sampleData(), plans = Object.fromEntries((c.plans ?? []).map(p => {
    const plan = { ...samplePlan(() => []), id: p.id };
    for (const k of DAY_KEYS) plan.days[k] = { name: p.names?.[k] ?? '', focus: p.focus?.[k] ?? '', optional: !!p.optional?.includes(k), exercises: (p.days[k] ?? []).map((n, i) => planExercise(`${k}-${i}`, n)) };
    return [p.id, { ...plan, ...(p.rotation ? { rotation: p.rotation } : {}) }];
  }));
  const data: AppData = {
    ...base, plans, activePlanId: c.active === undefined ? c.plans?.[0]?.id ?? null : c.active, workouts: workoutsOf(c.history ?? [], ''), settings: { ...base.settings, ...c.settings }, checkins: s.checkins ?? {}, water: s.water ?? {},
    ...(s.moves ? { moves: s.moves } : {}), ...(s.dayNotes ? { dayNotes: s.dayNotes } : {}), ...(s.extraDays ? { extraDays: s.extraDays } : {}), ...(s.rpg ? { rpg: s.rpg } : {}), gamification: { ...base.gamification, ...s.gamification },
    activities: Object.fromEntries((s.activities ?? []).map((date, i) => [`a${i}`, { id: `a${i}`, date, kind: 'corrida', minutes: 30 }])),
    profile: { ...base.profile, name: s.name ?? '', birthdate: s.birthdate ?? '', weightKg: s.weightKg ?? 80, waterGoalMl: s.waterGoalMl, weighIns: weighInsOf(s.weighIns ?? []), ...(s.goal ? { weightGoal: { startWeight: s.goal[0], targetWeight: s.goal[1], startedAt: '2026-01-01' } } : {}) }
  };
  const all = runRewards(data, { now: Date.parse(c.now), ...(c.from ? { from: c.from } : {}), actions: c.do });
  return c.expected ? Object.fromEntries(Object.keys(c.expected).map(k => [k, all[k as keyof RewardAnswer]])) : (({ catalogo: _c, ...rest }) => rest)(all);
}

/** Planos inteiros e o roteiro que os muda. */
function plansOf(c: Extract<ContractCase, { kind: 'planos' }>): unknown {
  const plans = Object.fromEntries(c.plans.map(p => {
    const { rotation: _r, ...plan } = { ...samplePlan(() => []), id: p.id, name: p.name ?? 'Plano' };
    for (const k of DAY_KEYS) plan.days[k] = { name: '', focus: '', optional: false, ...p.about?.[k], exercises: (p.days[k] ?? []).map((ex, i) => planExercise(ex.id ?? `${k}-${i}`, ex.name, ex)) };
    return [p.id, { ...plan, ...(p.linear ? { progression: 'linear' as const } : {}), ...(p.rotation ? { rotation: p.rotation } : {}) }];
  }));
  const all = runPlans(sampleData({ plans, activePlanId: c.plans[0]?.id ?? null, workouts: workoutsOf(c.history ?? [], '') }), { now: Date.parse(c.now), plan: c.open ?? c.plans[0]?.id ?? null, actions: c.do });
  return c.expected ? Object.fromEntries(Object.keys(c.expected).map(k => [k, all[k as keyof PlanAnswer]])) : all;
}

/** Contas intermediárias em milésimos: o resto é resíduo da soma, não resultado. O −0 vira 0. */
const tidy = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10_000) / 10_000 + 0 : v]));

/** O resultado do motor e o esperado, no mesmo formato. */
export function runCase(c: ContractCase): { got: unknown; want: unknown } {
  if (c.schema !== 1) throw new Error(`${c.id}: versão ${c.schema}`);
  switch (c.kind) {
    case 'abertura': {
      const { data, day, index } = dataOf(c, c.history);
      const { ex, decision } = openAt(data, day, index, c.today, c.light);
      return { got: { sets: ex.sets.map(writeSet), decision }, want: { ...c.expected, sets: readSets(c.expected.sets).map(writeSet) } };
    }
    case 'simulacao': return { got: simulate(c), want: c.steps.map(s => s.open) };
    case 'medidas': {
      const workouts = workoutsOf(c.history, c.exercise.name), w = workouts.at(-1)!, e = w.entries[0]!, best = bestSet(e);
      const opts = c.bodyWeight ? { bodyAt: (date: string) => bodyWeightAt({ weighIns: [], weightKg: c.bodyWeight! }, date) } : undefined;
      return {
        got: { volume: entryVolume(e, opts, w.date), best: best && writeSet(best), oneRepMax: bestE1rm(e)?.value ?? null, records: recordKinds(workouts, w, e), trend: compareWithLast(workouts, w, e)?.trend ?? null },
        want: c.expected
      };
    }
    case 'saude': {
      const { weightKg, heightCm, age, sex, activity, fatPercent = null, waterMl } = c.body, value = bmi(weightKg, heightCm)!, ideal = idealWeightRange(heightCm)!, metabolism = tmbMifflin(weightKg, heightCm, age, sex);
      const got = {
        mifflin: metabolism, harris: tmbHarrisBenedict(weightKg, heightCm, age, sex), katch: tmbKatchMcArdle(weightKg, fatPercent), daily: tdee(metabolism, activity),
        bmi: Math.round(value * 10) / 10, bmiLabel: bmiApplies(age) ? classifyBmi(value).label : null, ideal: [ideal.min, ideal.max], waterMl: waterGoalMl({ weightKg, activityLevel: activity, waterGoalMl: waterMl })
      };
      return { got: tidy(got), want: c.expected };
    }
    case 'calorias': return { got: workoutCalories(workoutsOf([c.workout], '')[0]!, c.bodyWeight, c.restSeconds), want: c.expected };
    case 'ritmo': {
      const p = weightPace(weighInsOf(c.weighIns), c.today, c.goal ? { startWeight: c.goal[0], targetWeight: c.goal[1] } : undefined);
      return { got: p && tidy({ kg: p.kgPerWeek, percent: p.pctPerWeek, status: p.status, range: p.range, weighIns: p.weighIns }), want: c.expected };
    }
    case 'faixa': {
      const range = e1rmRange(c.weight, c.reps);
      return { got: range && [range.low, range.high], want: c.expected };
    }
    case 'consulta': return { got: query(c), want: c.expected };
    case 'sessao': return { got: session(c), want: c.expected };
    case 'recompensas': return { got: rewards(c), want: c.expected };
    case 'planos': return { got: plansOf(c), want: c.expected };
    case 'datas': {
      const key = toDateKey(new Date(c.instant));
      return { got: { key, later: addDays(key, c.plus), week: weekStartOf(key, c.weekStart), weekday: weekdayName(key) }, want: c.expected };
    }
    case 'deload': {
      const data = sampleData({ workouts: workoutsOf(c.history, '') });
      data.settings = { ...data.settings, ...c.settings };
      const s = deloadSuggestion(data, fromDateKey(c.today));
      return { got: s && { reason: s.reason, week: s.week, text: s.text }, want: c.expected };
    }
    default: throw new Error(`tipo de caso desconhecido: ${JSON.stringify((c as Base).id)}`);
  }
}

// ---------- casos sorteados ----------

/** Sorteio repetível: os mesmos casos em qualquer máquina. */
export function dice(seed: number) {
  let n = seed;
  const next = () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return { int, chance: (p: number) => next() < p, pick: <T>(list: readonly T[]): T => list[int(0, list.length - 1)]! };
}

const NAMES = ['Supino Reto (Barra)', 'Supino Reto (Halteres)', 'Cadeira Extensora', 'Barra Fixa Assistida (Gravitron)', 'Paralela Assistida', 'Flexão de Braço', 'Barra Fixa', 'Rosca Direta (Barra W)', 'Agachamento Livre', 'Puxada Frontal (Polia)'];

/** `count` aberturas de treino variadas: planos, equipamentos, esforço, pausas, técnicas e dias leves. */
export function drawCases(count: number, seed: number): ContractCase[] {
  const { int, chance, pick } = dice(seed);
  return Array.from({ length: count }, (_, i): ContractCase => {
    const name = pick(NAMES), time = chance(0.05), min = int(3, 12), max = min + pick([0, 0, 2, 4]), sets = int(1, 5);
    const stack = chance(0.35) ? Array.from({ length: int(2, 12) }, (_, n) => (n + 1) * pick([5, 5, 7])).sort((a, b) => a - b).filter((w, n, all) => w !== all[n - 1]) : undefined;
    const kg = () => (stack && chance(0.8) ? pick(stack) : /Flexão|Barra Fixa$/.test(name) && chance(0.7) ? 0 : int(0, 48) * pick([0.5, 1.25, 2.5]));
    const planned: PlanInput = {
      id: 'e1', name, sets, reps: max, weight: kg(), ...(chance(0.8) ? { repMin: min, repMax: max } : {}), ...(time ? { mode: 'time' as const, seconds: 30 } : {}),
      ...(chance(0.4) ? { increment: pick([1, 1.25, 2.5, 5]) } : {}), ...(stack ? { stack } : {}), ...(chance(0.15) ? { perSide: true } : {}),
      ...(chance(0.15) ? { finisher: { technique: pick(['drop', 'restpause'] as const), sets: int(1, 3) } } : {}),
      ...(chance(0.12) ? { backoff: { percent: pick([60, 75, 85]), ...(chance(0.5) ? { reps: max + 2 } : {}) } } : {}),
      ...(chance(0.12) ? { toFailure: pick([true, 'all', [1, 3]] as const) as NonNullable<PlanExercise['toFailure']> } : {}),
      ...(chance(0.05) ? { lockWeight: true } : {}), ...(chance(0.07) ? { tm: int(20, 60) * 2.5, tmSince: '2026-08-10' } : chance(0.02) ? { wendler: true } : {}), ...(chance(0.1) ? { warmupSets: int(1, 3) } : {})
    };
    const other: PlanInput = { ...planned, id: 'e2', reps: max + 8, repMin: max + 5, repMax: max + 8 };
    const two = chance(0.15);
    const steady = kg();
    let day = 0;
    const today = '2026-10-15';
    // os dias são contados para trás a partir do último treino, e entram em ordem
    const last = pick([1, 3, 6, 7, 8, 14, 27, 28, 60]);
    const history = Array.from({ length: int(0, 7) }, (): WorkoutInput => {
      const date = addDays(today, -last - day);
      day += pick([0, 2, 3, 4, 7, 7, 14]);
      const weight = chance(0.75) ? steady : kg(), full = chance(0.65), rpe = chance(0.2) ? pick([6, 7, 8, 10]) : 0;
      const lines = Array.from({ length: Math.max(1, chance(0.8) ? sets : int(1, 5)) }, (_, n) => {
        const reps = Math.max(1, full ? max + (chance(0.1) ? 1 : 0) : int(min - 2, max));
        const flag = n > 0 && chance(0.12) ? pick([' drop', ' pausa', ' backoff', ' falha', ' plano']) : '';
        return `${reps}x${flag === ' drop' ? Math.round(weight * 1.6) / 2 : weight}${flag}${rpe ? ` rpe${rpe}` : ''}`;
      });
      const linked = two && chance(0.7);
      return {
        date, sets: chance(0.15) ? [`10x${Math.round(weight / 2)} aq`, ...lines] : lines, ...(time ? { mode: 'time' as const } : {}),
        ...(chance(0.12) ? { light: pick(['carga', 'series'] as const) } : chance(0.08) ? { deload: true as const } : {}), ...(chance(0.05) ? { aggregated: true as const } : {}),
        ...(linked ? pick([{ day: 'SEG' as const, slot: 'e1' }, { day: 'QUI' as const, slot: 'e2' }]) : { day: 'SEG' as const }), ...(chance(0.5) ? { at: `${date}T${int(10, 21)}:00:00.000Z` } : {})
      };
    }).reverse();
    const settings: Partial<Settings> = {
      ...(chance(0.2) ? { autoWarmup: true } : {}), ...(chance(0.1) ? { loadSource: pick(['last', 'plan'] as const) } : {}), ...(chance(0.25) ? { dumbbells: [4, 6, 8, 10, 14, 18, 24, 30] } : {}),
      ...(chance(0.1) ? { exerciseSteps: { [normalizeExerciseName(name)]: pick([1, 2, 5]) } } : {}), ...(chance(0.05) ? { deloadWeek: '2026-10-12' } : {}), ...(chance(0.1) ? { plates: [20, 10, 5] } : {}), ...(chance(0.1) ? { barWeight: 15 } : {})
    };
    return {
      id: `G${String(i).padStart(3, '0')}`, schema: 1, kind: 'abertura', today, plan: { days: two ? { SEG: [planned], QUI: [other] } : { SEG: [planned] } }, open: { day: 'SEG', id: 'e1' },
      ...(chance(0.1) ? { linear: true as const } : {}), ...(chance(0.2) ? { light: pick(['carga', 'series'] as const) } : {}), ...(Object.keys(settings).length ? { settings } : {}), history, expected: { sets: [], decision: null }
    };
  });
}

/** Os mesmos históricos, lidos como medidas do último treino. */
export const measureCases = (drawn: readonly ContractCase[]): ContractCase[] => drawn.flatMap((c, i): ContractCase[] => (c.kind === 'abertura' && c.history.length ? [{
  id: `H${c.id.slice(1)}`, schema: 1, kind: 'medidas', exercise: { name: c.plan!.days.SEG![0]!.name }, ...(i % 3 ? {} : { bodyWeight: 80 }), history: c.history,
  expected: { volume: 0, best: null, oneRepMax: null, records: [], trend: null }
}] : []));

const CARDIO = ['Esteira', 'Corrida', 'Caminhada', 'Bicicleta Ergométrica', 'Spinning', 'Elíptico (Transport)', 'Escada', 'Remo', 'Pular Corda', 'Natação'];

/** Saúde: corpos, treinos com cardio, pesagens e séries sorteados. */
export function healthCases(count: number, seed: number): ContractCase[] {
  const { int, chance, pick } = dice(seed);
  return Array.from({ length: count }, (_, i): ContractCase => {
    const id = `S${String(i).padStart(3, '0')}`, base = { id, schema: 1, expected: null };
    const tenth = (min: number, max: number) => int(min * 10, max * 10) / 10;
    switch (i % 4) {
      case 0: return { ...base, kind: 'saude', body: { weightKg: tenth(40, 160), heightCm: int(140, 205), age: int(16, 80), sex: pick(['masculino', 'feminino', ''] as const), activity: pick(['sedentario', 'moderado', 'intenso'] as const), ...(chance(0.6) ? { fatPercent: tenth(0, 75) } : {}), ...(chance(0.2) ? { waterMl: int(100, 9000) } : {}) } };
      case 1: {
        const entries: EntryInput[] = Array.from({ length: int(1, 5) }, () => (chance(0.3)
          ? { exercise: pick(CARDIO), mode: 'cardio' as const, sets: [], cardio: { minutes: int(5, 60), km: chance(0.7) ? tenth(0, 15) : 0 } }
          : { exercise: pick(NAMES), sets: [`${int(1, 5)}*${int(1, 20)}x${int(0, 80) * 1.25}`, ...(chance(0.3) ? ['10x20 aq'] : [])] }));
        return { ...base, kind: 'calorias', bodyWeight: tenth(45, 130), restSeconds: pick([0, 60, 90, 180]), workout: { date: '2026-10-01', entries, ...(chance(0.7) ? { durationMin: int(1, 120) } : {}) } };
      }
      case 2: {
        const start = tenth(50, 120), target = start + pick([-10, -0.5, 0, 0.4, 8]);
        return { ...base, kind: 'ritmo', today: '2026-10-22', goal: chance(0.7) ? [start, target] : null, weighIns: Array.from({ length: int(0, 9) }, () => `${addDays('2026-10-22', -int(-1, 25))} ${Math.round((start + tenth(-2, 2)) * 10) / 10}`) };
      }
      default: return { ...base, kind: 'faixa', weight: int(0, 160) * 1.25, reps: int(1, 14) };
    }
  });
}

const VARIED = [...NAMES, 'Supino Reto (Barra)', 'Remada Curvada (Barra)', 'Levantamento Terra', 'Desenvolvimento Militar (Barra)', 'Tríceps na Polia (Corda)', 'Panturrilha em Pé', 'Prancha', 'Exercício de Fora da Biblioteca'];

/** Históricos inteiros, com vários exercícios por treino, para as consultas de Início e Progresso. */
export function queryCases(count: number, seed: number): ContractCase[] {
  const { int, chance, pick } = dice(seed);
  return Array.from({ length: count }, (_, i): ContractCase => {
    // metade dos dias cai no começo da semana, do mês ou do ano, onde aparecem os resumos
    const today = chance(0.5) ? pick(['2026-11-02', '2026-10-12', '2026-12-01', '2027-01-01', '2027-01-03']) : addDays('2026-09-01', int(0, 150));
    const now = `${today}T${two(int(0, 23))}:${two(int(0, 59))}:00.000Z`, names = Array.from({ length: int(2, 7) }, () => pick(VARIED));
    let day = int(-1, 4);
    const history = Array.from({ length: int(0, 14) }, (): WorkoutInput => {
      const date = addDays(today, -day);
      day += pick([0, 1, 2, 2, 3, 7, 25]);
      const entries = Array.from({ length: int(1, 5) }, (): EntryInput => (chance(0.12)
        ? { exercise: pick(CARDIO), mode: 'cardio', sets: [], cardio: { minutes: int(5, 60), km: int(0, 9) } }
        : {
          exercise: pick(names), sets: [...(chance(0.2) ? ['10x20 aq'] : []), `${int(1, 5)}*${int(1, 15)}x${int(0, 60) * 2.5}`, ...(chance(0.3) ? [`${int(1, 12)}x${int(0, 60) * 2.5}${pick(['', ' drop', ' falha'])}`] : [])],
          ...(chance(0.06) ? { mode: 'time' as const } : {}), ...(chance(0.1) ? { perSide: true as const } : {}), ...(chance(0.04) ? { aggregated: true as const, sets: [] } : {})
        }));
      const at = chance(0.7) ? `${date}T${two(int(0, 22))}:${two(int(0, 59))}:00.000Z` : undefined;
      return {
        date, entries, ...(at ? { at, ...(chance(0.7) ? { end: new Date(Date.parse(at) + int(10, 100) * 60_000).toISOString() } : {}) } : {}),
        ...(chance(0.6) ? { durationMin: int(5, 110) } : {}), ...(chance(0.08) ? { light: 'carga' as const } : {})
      };
    }).reverse();
    const start = int(500, 1200) / 10, settings: Partial<Settings> = {
      ...(chance(0.4) ? { weekStart: pick(['dom', 'sab'] as const) } : {}), ...(chance(0.3) ? { volumeWarmup: true } : {}), ...(chance(0.4) ? { volumeBodyweight: true } : {}),
      ...(chance(0.3) ? { weeklySetTargets: { Peito: { min: int(0, 12), max: int(5, 45) }, Costas: { min: 4, max: 8 } } } : {})
    };
    return {
      id: `Q${String(i).padStart(3, '0')}`, schema: 1, kind: 'consulta', now, ...(Object.keys(settings).length ? { settings } : {}),
      body: {
        ...(chance(0.9) ? { weightKg: start + int(-30, 30) / 10 } : {}), sex: pick(['masculino', 'feminino', ''] as const), ...(chance(0.6) ? { goal: [start, start + pick([-8, 0, 5])] as [number, number] } : {}),
        weighIns: Array.from({ length: int(0, 9) }, (_x, n) => `${addDays(today, -4 * (9 - n))} ${Math.round(start * 10 + int(-20, 20)) / 10}`)
      },
      checkins: [...new Set([...history.map(w => w.date), addDays(today, -int(0, 60))])].sort(), history, expected: null
    };
  });
}

/** Treinos em andamento: planos com supersets, cardio e reservas, e um roteiro sorteado de ações. */
export function sessionCases(count: number, seed: number): ContractCase[] {
  const { int, chance, pick } = dice(seed), start = '2026-10-15T13:00:00.000Z';
  const planned = (id: string): PlanInput => {
    const name = pick(VARIED), max = int(5, 15);
    if (chance(0.12)) return { id, name: pick(CARDIO), mode: 'cardio', minutes: pick([10, 20, 35]), km: pick([0, 3, 5.5]), restSeconds: 60 };
    return {
      id, name, sets: int(1, 5), reps: max, repMin: Math.max(1, max - 4), repMax: max, weight: /Flexão|Barra Fixa$/.test(name) ? 0 : int(2, 40) * 2.5,
      ...(chance(0.1) ? { mode: 'time' as const, seconds: 40 } : {}), ...(chance(0.2) ? { restSeconds: pick([0, 45, 180]) } : {}), ...(chance(0.45) ? { superset: pick(['a', 'b']) } : {}), ...(chance(0.3) ? { supersetRest: pick([0, 20]) } : {}),
      ...(chance(0.15) ? { optional: true } : {}), ...(chance(0.15) ? { perSide: true, sideRestSeconds: 15 } : {}), ...(chance(0.15) ? { warmupSets: int(1, 2) } : {}), ...(chance(0.2) ? { finisher: { technique: pick(['drop', 'restpause'] as const), sets: 1 } } : {}),
      ...(chance(0.1) ? { backoff: { percent: 80 } } : {}), ...(chance(0.1) ? { toFailure: true as const } : {}), ...(chance(0.1) ? { lockWeight: true as const } : {}), ...(chance(0.15) ? { stack: [5, 10, 15, 25, 35, 50, 70] } : {}), ...(chance(0.08) ? { tm: 80, tmSince: '2026-08-10' } : {}),
      ...(chance(0.1) ? { repHold: 3 } : {}), ...(chance(0.15) ? { tip: 'devagar' } : {}), ...(chance(0.4) ? { alternatives: [{ name: pick(VARIED), mode: 'reps' as const }, { name: 'Prancha', mode: 'time' as const }] } : {})
    };
  };
  const dayOf = (from: string) => Array.from({ length: int(1, 5) }, (_, i) => planned(`${from}${i}`));
  return Array.from({ length: count }, (_, i): ContractCase => {
    const days = { SEG: dayOf('s'), QUI: dayOf('q') }, other = chance(0.4) ? { SEG: dayOf('o') } : undefined, known = [...days.SEG, ...days.QUI];
    const lap = pick([2, 7, 10, 25]);
    const history = Array.from({ length: int(0, 5) }, (_x, n): WorkoutInput => {
      const date = addDays('2026-10-15', -lap * (5 - n)), day = pick(['SEG', 'QUI'] as const);
      return {
        date, at: `${date}T12:00:00.000Z`, day, ...(chance(0.1) ? { light: 'carga' as const } : {}),
        entries: [...days[day], pick(known)].filter(() => chance(0.8)).map((e): EntryInput => (e.mode === 'cardio'
          ? { exercise: e.name, mode: 'cardio', sets: [], slot: e.id!, cardio: { minutes: 20, km: 2, ...(chance(0.6) ? { level: int(1, 12) } : {}) } }
          : { exercise: e.name, ...(e.mode ? { mode: e.mode } : {}), ...(chance(0.8) ? { slot: e.id! } : {}), sets: [`${e.sets}*${chance(0.6) ? e.reps : int(3, 12)}x${e.weight}`, ...(chance(0.15) ? [`8x${e.weight! / 2} drop`] : [])] }))
      };
    }).filter(w => w.entries!.length);
    // quase sempre um lugar que existe; às vezes, um que não
    const e = () => int(0, chance(0.05) ? 9 : 3), s = () => int(0, chance(0.05) ? 25 : 4), name = () => pick([...VARIED, ...CARDIO, ...known.map(k => k.name)]);
    const moves: (() => Action)[] = [
      () => ['mudar', e(), s(), { ...(chance(0.6) ? { weight: int(-1, 60) * 1.25 } : {}), ...(chance(0.6) ? { reps: int(-1, 20) } : {}), ...(chance(0.1) ? { kind: pick(['work', 'warmup']) } : {}) }],
      () => ['travar', e(), chance(0.7)], () => ['descanso', e(), pick([null, 0, 75, 900])], () => ['descanso da serie', e(), s(), pick([null, 0, 30, -5])], () => ['mais serie', e()], () => ['mais aquecimento', e()],
      () => ['menos aquecimento', e()], () => ['tirar serie', e(), s()], () => ['falha', e(), s()], () => ['tecnica', e(), s(), pick(['drop', 'restpause'])], () => ['esforco', e(), s(), pick([null, 5, 6, 7.5, 10])],
      () => ['nota da serie', e(), s(), pick(['', '  senti  o ombro ', 'x'.repeat(230)])], () => ['copiar serie', e(), s()], () => ['devolver serie', e(), int(-1, 9), pick(['10x20 falha', '8x40 aq auto', '5x5 rpe8'])],
      () => ['concluir', e(), chance(0.8)], () => ['cardio', e(), pick([{ minutes: 700.4 }, { km: 3.14, level: 7 }, { level: 0 }, { done: true }])], () => ['nota', e(), pick(['', ' boa ', 'n'.repeat(520)])], () => ['ajustar', e(), pick([-5, -2.5, 1.25, 2.5, 5])],
      () => ['volta da pausa', e(), int(1, 40) * 2.5], () => ['trocar', e(), name()], () => ['trocar', e(), pick(known).name], () => ['acrescentar', name()], () => ['tirar exercicio', e()], () => ['check-in', { sono: int(0, 6), dor: int(1, 5) }],
      () => ['leve', pick(['carga', 'series'])], () => ['juntar', pick(['SEG', 'QUI', 'TER'])], () => ['juntar', pick(['SEG', 'QUI']), 'p2'], () => ['sobras', name(), pick(known).name], () => ['superset', e()], () => ['superset', e()], () => ['pausar'], () => ['continuar'],
      () => ['previa'], () => ['comecar'], () => ['mexer'], () => ['esquecido', pick([0, 5, 30])], () => ['proximo', e()], () => ['reabrir', pick([30, 3600, 50_000])], () => ['repetir', 60], () => ['esperar', pick([20, 100, 900, 20_000])]
    ];
    const settings: Partial<Settings> = {
      ...(chance(0.4) ? { autoWarmup: true } : {}), ...(chance(0.3) ? { warmupRest: pick([0, 40]) } : {}), ...(chance(0.3) ? { restSeconds: 120 } : {}), ...(chance(0.3) ? { dumbbells: [4, 6, 8, 10, 14, 18, 24, 30] } : {}), ...(chance(0.1) ? { newExerciseSets: 4, newExerciseReps: 12 } : {})
    };
    return {
      id: `T${String(i).padStart(3, '0')}`, schema: 1, kind: 'sessao', now: start, days, ...(chance(0.5) ? { names: { SEG: 'Segunda: Peito', QUI: 'Quinta-feira: Pernas' } } : {}), ...(other ? { other } : {}), ...(chance(0.1) ? { linear: true as const } : {}),
      ...(chance(0.1) ? { start: { free: true as const } } : chance(0.1) ? { start: { past: { date: '2026-10-11', time: pick(['7:05', '18:30', 'cedo']), minutes: pick([0, 45, 999]) } } } : {}),
      ...(Object.keys(settings).length ? { settings } : {}), history,
      do: Array.from({ length: int(4, 24) }, () => (chance(0.35) ? ['marcar', e(), s()] : pick(moves)()) as Action), expected: undefined as never
    };
  });
}
/** Meses de treino e um roteiro sorteado de presença, água, remarcação, rotação e modo RPG. */
export function rewardCases(count: number, seed: number): ContractCase[] {
  const { int, chance, pick } = dice(seed), today = '2026-10-15';
  const day = (min: number, max: number) => addDays(today, int(min, max)), slot = () => pick([...DAY_KEYS, 'rest'] as RotationSlot[]);
  const dates = <T>(n: number, min: number, max: number, value: () => T) => Object.fromEntries(Array.from({ length: n }, () => [day(min, max), value()]));
  return Array.from({ length: count }, (_, i): ContractCase => {
    const long = chance(0.25), dense = pick([0.35, 0.5, 0.7]), planOf = (id: string): RewardPlan => {
      const days = Object.fromEntries(DAY_KEYS.filter(() => chance(dense)).map(k => [k, chance(0.06) ? [' '] : Array.from({ length: int(1, 4) }, () => pick(VARIED))])), used = Object.keys(days) as DayKey[];
      return {
        id, days, ...(chance(0.7) ? { names: { SEG: 'Segunda: Peito (opcional)', TER: 'Terça-feira - Costas', QUA: 'quarta: ', QUI: 'D (Opcional) ', SEX: 'Sexta', SAB: 'SÁBADO: Pernas' } } : {}), ...(chance(0.5) ? { focus: { SEG: 'Peito', QUA: 'Ombro' } } : {}),
        ...(chance(0.3) ? { optional: used.slice(0, 1) } : {}),
        ...(chance(0.4) ? { rotation: { order: Array.from({ length: int(0, 8) }, slot), perWeek: int(1, 7), ...(chance(0.3) ? { restartAt: `${day(-20, -1)}T${pick(['01', '15', '23'])}:00:00.000Z` } : {}), ...(chance(0.3) ? { startIndex: int(0, 9) } : {}) } } : {})
      };
    };
    const plans = chance(0.06) ? [] : [planOf('p1'), planOf('p2')], names = Array.from({ length: 6 }, () => pick(VARIED));
    let back = 0, heavy = int(8, 40) * 2.5;
    const history = Array.from({ length: long ? int(25, 70) : int(0, 10) }, (): WorkoutInput => {
      const date = addDays(today, -back), hour = int(9, 26), at = `${addDays(date, hour > 23 ? 1 : 0)}T${two(hour % 24)}:${two(int(0, 59))}:00.000Z`;
      back += long ? pick([0, 1, 1, 1, 2, 2, 3]) : pick([0, 1, 1, 2, 3, 9]);
      heavy = Math.max(2.5, heavy - pick([0, 0, 0, 2.5]));
      const entries = Array.from({ length: int(1, 4) }, (): EntryInput => (chance(0.2) ? { exercise: pick(CARDIO), mode: 'cardio', sets: [], cardio: { minutes: int(5, 60), km: 0 } }
        : { exercise: pick(names), sets: [`${int(1, 5)}*${int(3, 14)}x${chance(0.15) ? 0 : heavy}`], ...(chance(0.06) ? { mode: 'time' as const } : {}) }));
      return { date, ...(chance(0.9) ? { at, ...(chance(0.7) ? { end: new Date(Date.parse(at) + int(20, 80) * 60_000).toISOString() } : {}) } : {}), day: pick(DAY_KEYS), ...(chance(0.1) ? { plan: '' } : chance(0.1) ? { plan: 'p2' } : {}), ...(chance(0.4) ? { durationMin: int(20, 80) } : {}), entries };
    }).reverse().map((w, n, all) => ({ w, n, all })).sort((a, b) => (a.w.date !== b.w.date ? (a.w.date < b.w.date ? -1 : 1) : (a.w.at ?? '') < (b.w.at ?? '') ? -1 : (a.w.at ?? '') > (b.w.at ?? '') ? 1 : 0)).map(x => x.w);
    const checkins = { ...Object.fromEntries(history.filter(() => chance(0.95)).map(w => [w.date, { dayKey: w.day! }])), ...(chance(0.3) ? dates(3, -30, -1, () => ({ dayKey: null })) : {}) };
    const id = () => `w${String(int(0, Math.max(0, history.length - 1))).padStart(3, '0')}`, base = pick([0, 0, 350, 7900, 60_000]);
    const checkinXP = Object.fromEntries(Object.keys(checkins).map(d => [d, chance(0.8) ? { amount: 100, full: true } : { amount: 50, full: false }]));
    const first = pick([['espadachim', 'cavaleiro', 'templario'], ['arqueiro', 'cacador', 'menestrel'], ['gatuno', 'assassino', 'arruaceiro'], ['novico', 'sacerdote', 'monge'], ['mago', 'bruxo', 'sabio'], ['mercador', 'ferreiro', 'alquimista']] as const);
    const path = (long && chance(0.7) ? [first[0], ...(chance(0.4) ? [pick([first[1], first[2], 'monge'])] : [])] : []).map(classId => ({ classId, at: '2026-09-01T00:00:00.000Z' }));
    const state: RewardState = {
      checkins, gamification: { baseXP: base, checkinXP, totalXP: base + Object.values(checkinXP).reduce((n, r) => n + r.amount, 0), longestStreak: int(0, 40), ...(chance(0.2) ? { bigWeightJump: true } : {}) },
      ...(chance(0.2) ? { dayNotes: dates(3, -12, 6, () => ({ reason: pick(['doente', 'feriado'] as const) })) } : {}), ...(chance(0.2) ? { activities: Object.keys(dates(4, -12, 0, () => 0)) } : {}), ...(chance(0.3) ? { water: dates(3, -2, 0, () => int(1, 12) * 250) } : {}),
      ...(chance(0.6) ? { rpg: { enabled: chance(0.85), theme: 'classico' as const, path, points: chance(0.4) ? { for: int(0, 6), sor: 1 } : {}, ...(chance(0.5) ? { celebrated: { classId: pick(['aprendiz', first[0]]), level: int(1, 12) } } : {}) } } : {}),
      ...(chance(0.2) ? { birthdate: '1990-10-15', name: 'Ana' } : {}), ...(chance(0.2) ? { waterGoalMl: 1500 } : {}), ...(chance(0.4) ? { goal: [82, pick([74, 88, 82])] as [number, number], weighIns: ['2026-10-01 82', '2026-10-08 81.4'] } : {})
    };
    // a mesma origem no remarcar e no desfazer, para o par acontecer
    const origin = day(0, 3);
    const moves: (() => RewardAction)[] = [
      () => ['presenca', pick([null, 'SEG', 'QUI'])], () => ['presenca', null], () => ['agua', pick([250, 1500, 3000, -500])], () => ['pesar', int(700, 900) / 10, day(-12, 1)], () => ['apagar pesagem', '2026-10-08'], () => ['apagar treino', id()], () => ['devolver treino', id()],
      () => ['mudar data', id(), day(-20, 1)], () => ['mudar data', id(), day(-20, 1)], () => ['remarcar', today, day(1, 7)], () => ['remarcar', origin, addDays(origin, int(1, 7))], () => ['remarcar', origin, addDays(origin, int(1, 4))], () => ['remarcar', day(0, 4), day(1, 9)], () => ['desfazer', origin], () => ['desfazer', day(0, 7)], () => ['falta', day(-3, 5), pick(['doente', 'viajando', null])],
      () => ['a mais', day(-1, 6), Array.from({ length: int(0, 5) }, () => pick(DAY_KEYS))], () => ['abrir'], () => ['salto'], () => ['plano', pick(['p1', 'p2', 'p9'])], () => ['rpg', chance(0.8)], () => ['classe', pick([...first, 'mago'])], () => ['classe', first[1]],
      () => ['ponto', pick(['for', 'vit', 'sor']), pick([1, 1, -1])], () => ['comemorar'], () => ['em', `${day(0, 2)}T${two(int(0, 23))}:30:00.000Z`],
      ...(plans.length ? [() => ['proximo', int(0, 8)], () => ['recomecar'], () => ['mover lugar', int(0, 7), pick([1, -1])], () => ['por lugar', slot()], () => ['tirar lugar', int(0, 8)], () => ['por semana', int(0, 9)]] as (() => RewardAction)[] : [])
    ];
    // refazer os últimos dias, como no relatório
    const redo = history.length > 3 && chance(0.4) ? Math.max(0, history.length - int(2, 10)) : -1, from = redo < 0 ? undefined : history[redo]!.date;
    const again = from ? history.flatMap((w, n): RewardAction[] => (w.date < from ? [] : [['em', w.end ?? `${w.date}T${pick(['12', '23'])}:10:00.000Z`], ['salvar', `w${String(n).padStart(3, '0')}`, chance(0.8), ...(chance(0.1) ? [true] : [])]])) : [];
    const settings: Partial<Settings> = { ...(chance(0.3) ? { weekStart: pick(['dom', 'sab'] as const) } : {}), ...(chance(0.4) ? { activitiesKeepStreak: true } : {}), ...(chance(0.1) ? { deloadWeek: '2026-10-12' } : {}) };
    return {
      id: `R${String(i).padStart(3, '0')}`, schema: 1, kind: 'recompensas', now: `${today}T${pick(['12', '17', '22'])}:00:00.000Z`, ...(from ? { from } : {}), plans, ...(chance(0.05) ? { active: null } : {}), ...(Object.keys(settings).length ? { settings } : {}), state, history,
      do: [...again, ...(from ? [['em', `${today}T22:00:00.000Z`] as const] : []), ...Array.from({ length: int(1, 10) }, () => pick(moves)())].filter(a => (plans.length || a[0] !== 'a mais') && (history.length || a[0] !== 'devolver treino')), expected: undefined as never
    };
  });
}

/** Históricos longos o bastante para a segunda classe: um par por classe, e um com a primeira completa e a segunda por escolher. */
export function classCases(seed: number): ContractCase[] {
  const { int, chance, pick } = dice(seed), today = '2026-10-15', paths = RPG_CLASSES.filter(c => c.tier === 2).flatMap(c => [[c.parent!, c.id], [c.parent!, c.id], [c.parent!]]);
  return paths.map((path, i): ContractCase => {
    let back = 0;
    const history = Array.from({ length: 130 }, (): WorkoutInput => {
      const date = addDays(today, -back), at = `${date}T12:00:00.000Z`;
      back += pick([1, 1, 1, 1, 2]);
      const entries: EntryInput[] = [{ exercise: pick(VARIED), sets: [`${int(3, 12)}*${int(4, 12)}x${chance(0.2) ? 0 : int(8, 60) * 2.5}`] }, ...(chance(i % 2 ? 0.1 : 0.5) ? [{ exercise: pick(CARDIO), mode: 'cardio' as const, sets: [], cardio: { minutes: int(5, 60), km: 0 } }] : [])];
      return { date, at, day: 'SEG', ...(chance(0.2) ? { plan: '' } : {}), durationMin: int(30, 65), entries };
    }).reverse();
    const some = <T>(value: T) => Object.fromEntries(history.filter(() => chance(0.3)).map(w => [w.date, value]));
    return {
      id: `K${String(i).padStart(3, '0')}`, schema: 1, kind: 'recompensas', now: `${today}T12:00:00.000Z`, plans: [{ id: 'p1', days: { SEG: ['Supino Reto'], QUA: ['Supino Reto'], SEX: ['Supino Reto'], SAB: ['Supino Reto'] } }], history, do: [],
      state: { rpg: { enabled: true, theme: 'classico', path: path.map(classId => ({ classId, at: '2026-09-01T00:00:00.000Z' })), points: {} }, gamification: { waterBonus: some(10), achievements: { primeiro_checkin: '2026-05-01' } }, weighIns: Object.keys(some(1)).map(d => `${d} 80`) }, expected: { personagem: [] }
    };
  });
}

/** Dois ou três planos, treinos que saíram um pouco diferentes deles, e um roteiro sorteado de edições. */
export function planCases(count: number, seed: number): ContractCase[] {
  const { int, chance, pick } = dice(seed);
  const planned = (id: string): PlanInput => {
    const name = pick(VARIED), max = int(5, 15);
    if (chance(0.12)) return { id, name: pick(CARDIO), mode: 'cardio', minutes: pick([0, 10, 35]), km: pick([0, 5.5]) };
    return {
      id, name, sets: int(1, 5), reps: max, ...(chance(0.6) ? { repMin: Math.max(1, max - pick([0, 2, 4])), repMax: max } : {}), weight: int(0, 40) * 2.5, minutes: 0,
      ...(chance(0.12) ? { mode: 'time' as const, seconds: 40 } : {}), ...(chance(0.3) ? { restSeconds: pick([0, 45, 180]) } : {}), ...(chance(0.35) ? { superset: pick(['a', 'b']) } : {}), ...(chance(0.2) ? { supersetRest: 20 } : {}),
      ...(chance(0.15) ? { optional: true } : {}), ...(chance(0.15) ? { perSide: true, sideRestSeconds: 15 } : {}), ...(chance(0.15) ? { warmupSets: 2 } : {}), ...(chance(0.15) ? { finisher: { technique: pick(['drop', 'restpause'] as const), sets: 1 } } : {}),
      ...(chance(0.1) ? { backoff: { percent: 80 } } : {}), ...(chance(0.15) ? { toFailure: pick([true, 'all', [1, 3]] as const) as NonNullable<PlanExercise['toFailure']> } : {}), ...(chance(0.25) ? { lockWeight: true as const } : {}), ...(chance(0.15) ? { stack: [5, 10, 17.5] } : {}),
      ...(chance(0.1) ? { tm: 80, tmSince: '2026-08-10' } : {}), ...(chance(0.1) ? { repHold: 3, increment: 1.25 } : {}), ...(chance(0.15) ? { tip: 'devagar' } : {}), ...(chance(0.3) ? { alternatives: [{ name: pick(VARIED), mode: 'reps' as const }, { name: 'Prancha', mode: 'time' as const }] } : {})
    };
  };
  const sheet = (id: string): PlanSheet => {
    const days = Object.fromEntries(DAY_KEYS.filter(() => chance(0.55)).map(k => [k, Array.from({ length: chance(0.12) ? int(8, 10) : int(1, 4) }, (_, n) => planned(`${k}${n}`))])) as PlanSheet['days'];
    if (chance(0.25) && days.SEG) days.SEX = days.SEG.map(e => ({ ...e, id: `x${e.id}` }));
    const about = Object.fromEntries(DAY_KEYS.filter(k => days[k] && chance(0.8)).map(k => [k, { name: `Treino ${k}`, focus: pick(['', 'Peito']), optional: chance(0.2), ...(chance(0.2) ? { note: 'sem pressa' } : {}), ...(chance(0.15) ? { second: pick(DAY_KEYS) } : {}) }]));
    return { id, name: `Plano ${id}`, days, about, ...(chance(0.15) ? { linear: true as const } : {}), ...(chance(0.35) ? { rotation: { order: [...DAY_KEYS.filter(k => days[k]), ...(chance(0.5) ? ['rest' as const] : []), ...Array.from({ length: pick([0, 0, 9]) }, () => pick(DAY_KEYS))], perWeek: int(1, 7), ...(chance(0.3) ? { restartAt: '2026-10-02T12:00:00.000Z', startIndex: 1 } : {}) } } : {}) };
  };
  return Array.from({ length: count }, (_, i): ContractCase => {
    const plans = ['p1', 'p2'].map(sheet), slots = plans.flatMap(p => DAY_KEYS.flatMap(k => (p.days[k] ?? []).map(e => ({ p: p.id, k, e }))));
    const history = Array.from({ length: int(1, 5) }, (_x, n): WorkoutInput => {
      const date = addDays('2026-10-15', n - 6), plan = pick(plans), day = pick(DAY_KEYS.filter(k => plan.days[k]).concat(chance(0.1) ? ['DOM'] : [])) ?? 'SEG', drift = pick([0, 0, 1, 3, -4]);
      return {
        date, plan: plan.id, ...(chance(0.95) ? { day } : {}), ...(chance(0.8) ? { dayName: pick(['Peito e tríceps', 'Treino livre', '  Costas ']) } : {}), ...(chance(0.08) ? { light: 'carga' as const } : chance(0.08) ? { deload: true as const } : {}),
        entries: [...(plan.days[day] ?? []).filter(() => chance(0.85)).map((e): EntryInput => {
          const swapped = chance(0.12), exercise = swapped ? pick(VARIED) : e.name, link = { ...(chance(0.95) ? { slot: e.id! } : {}), ...(chance(0.06) ? { slotDay: pick(DAY_KEYS) } : {}) };
          if (e.mode === 'cardio') return { exercise, mode: 'cardio', sets: [], ...link, cardio: { minutes: int(5, 40), km: int(0, 5) } };
          const reps = Math.max(1, (e.mode === 'time' ? 40 : e.reps!) + drift), kg = e.weight! + pick([0, 0, 2.5]), n = Math.max(1, e.sets! + pick([0, 0, 0, 1, -1]));
          return { exercise, ...(e.mode ? { mode: e.mode } : {}), ...link, ...(chance(0.2) ? { perSide: true as const } : {}), sets: [...(chance(0.2) ? [`${int(1, 7)}*10x5 aq`] : []), `${n}*${reps}x${kg}`, ...(chance(0.15) ? [`${Math.max(1, reps - 2)}x${kg}`] : []), ...(chance(0.2) ? [`${int(1, 4)}*8x${kg / 2} ${pick(['drop', 'pausa', 'plano', 'backoff'])}`] : [])] };
        }), ...Array.from({ length: pick([0, 0, 1, 2]) }, (): EntryInput => (chance(0.2) ? { exercise: pick(CARDIO), mode: 'cardio', sets: [], added: true, cardio: { minutes: 15, km: 2 } } : { exercise: pick(VARIED), added: true, sets: [`3*${int(6, 12)}x${int(0, 30) * 2.5}`] }))]
      };
    }).filter(w => w.entries!.length);
    const at = () => pick(slots.length ? slots : [{ p: 'p1', k: 'SEG' as DayKey, e: { id: 'nada', name: 'x' } }]), name = () => pick([...VARIED, ...CARDIO, ' prancha ']), w = () => `w${String(int(0, history.length - 1)).padStart(3, '0')}`;
    const slot = (fn: (k: DayKey, id: string) => PlanAction) => () => { const s = at(); return fn(s.k, chance(0.05) ? 'nada' : s.e.id!); };
    const moves: (() => PlanAction)[] = [
      () => ['em', addDays('2026-10-15', int(0, 9)) + 'T12:00:00.000Z'], () => ['abrir', pick(['p1', 'p2', 'novo'])], () => ['do zero', pick(['  Força ', '', 'x'.repeat(90)]), DAY_KEYS.filter(() => chance(0.4)), chance(0.4)], () => ['copiar'], () => ['apagar', pick(['p1', 'p2', 'novo', 'copia'])],
      () => ['juntar', pick(['p1', 'p2'])], () => ['juntar', pick(['p1', 'p2'])], () => ['dia', pick(DAY_KEYS), pick([{ name: 'Outro nome' }, { focus: 'Pernas', optional: true }, { note: 'calma', second: 'QUI' as const }, { second: null, note: '' }])], () => ['limpar', pick(DAY_KEYS)],
      () => ['por', pick(DAY_KEYS), name(), pick([null, 4, 30]), pick([null, 0, 12])], slot((k, id) => ['duplicar', k, id]), slot((k, id) => ['tirar', k, id]), slot((k, id) => ['devolver', k, int(-1, 9), k, id]), slot((k, id) => ['mover', k, id, pick([1, -1] as const)]), slot((k, id) => ['mover', k, id, pick([1, -1] as const)]),
      slot((k, id) => ['mudar', k, id, pick([{ sets: 4, reps: 8 }, { lockWeight: null, warmupSets: 0 }, { tm: 100, wendler: true, tmSince: '2026-10-01' }, { tm: null, wendler: null, tmSince: null }, { finisher: { technique: 'drop' as const, sets: 2 }, toFailure: [2] }, { backoff: { percent: 70, reps: 12 }, stack: [10, 20] }, { tip: '', restSeconds: null }])]),
      slot((k, id) => ['descanso', k, id, pick([null, 0, 90, 900])]), slot((k, id) => ['trocar', k, id, name()]), slot((k, id) => ['trocar', k, id, name()]), slot((k, id) => ['reserva', k, id, name()]), slot((k, id) => ['tirar reserva', k, id, int(0, 2)]), () => ['superset', pick(DAY_KEYS), int(0, 4)], () => ['superset', pick(DAY_KEYS), int(0, 4)],
      () => ['ligar rotação'], () => ['desligar rotação'], () => ['sem repetidos'],
      ...(history.length ? [() => ['de treino', w()], () => ['treino no dia', w(), pick(DAY_KEYS)], () => ['conferir', w()], () => ['conferir', w()], () => ['novos', w()], () => ['novos', w()], () => ['levar', w()], () => ['levar', w()], () => ['levar', w(), pick([['swap', 'sets'], ['reps'], ['weight', 'seconds'], ['dropped']])]] as (() => PlanAction)[] : [])
    ];
    return { id: `E${String(i).padStart(3, '0')}`, schema: 1, kind: 'planos', now: '2026-10-15T13:00:00.000Z', plans, ...(chance(0.3) ? { open: 'p2' } : {}), history, do: Array.from({ length: int(3, 16) }, () => pick(moves)()), expected: undefined as never };
  });
}
