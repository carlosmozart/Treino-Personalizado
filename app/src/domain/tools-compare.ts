// KT15.5: textos da IA, revisão do plano, busca, treino digitado, relógio, sono e protocolo nos dois motores, só
// para comparar. O Kotlin responde em ToolsScript.kt e ProtocolScript.kt. Texto longo vai em linhas, para a
// diferença dizer onde está.
import { EXERCISE_LIBRARY, isCardioName } from '../data/exercise-library';
import { parseAiPlan, type DayKey } from './ai-plan';
import { buildAiPrompt, buildConvertPrompt, suggestedGoal, trainingDaysOfActive, type AiGoal, type AiPromptOptions } from './ai-prompt';
import { applyReview, buildReviewPrompt, planBlock, reviewChanges } from './ai-review';
import { toDateKey, type DateKey } from './dates';
import type { Activity, AppData, DoseRoute, HealthEntry, Plan, Protocol, Workout } from './model';
import * as P from './protocol';
import { estimateCurve, halfLifeText } from './protocol-curve';
import { doseRemindersFor } from './protocol-reminders';
import { inStockUnit, itemStock, setStock, stockText, stockUnit } from './protocol-stock';
import { searchNames, searchPool } from './search';
import { normalizeExerciseName } from './text';
import { describeTyped, parseTypedWorkout, typedWorkout, type NamePool } from './typed-workout';
import * as W from './watch';
import { sleepByDay, sleepVsWorkout, summarize } from './watch-trends';
import { describeEntry } from './workouts';

/** O que os textos da IA leem dos dados, como texto JSON. */
type AskData = Pick<AppData, 'profile' | 'plans' | 'activePlanId' | 'workouts' | 'settings'>;
interface Pool { names: string[]; done: string[]; favorites: string[]; aliases: Record<string, string[]> }
export type ProtocolAction = [string, ...unknown[]];

export type ToolsAsk =
  | { do: 'pedido ia'; data: string; options: AiPromptOptions; now: number }
  | { do: 'pedido converter'; text: string }
  | { do: 'pedido revisao'; data: string; plan: string; goal: AiGoal; notes: string; now: number }
  | { do: 'revisao'; plan: string; text: string; cardio: string[]; skip: number }
  | { do: 'buscar'; queries: string[]; pool: Pool }
  | { do: 'digitado'; text: string; pool: Pool; cardio: string[]; date: DateKey; time: string; minutes: number; title: string }
  | { do: 'relogio'; workouts: string; sessions: (W.WatchSession & { title?: string })[]; samples: [number, number][]; written: Record<string, string>; activities: Activity[]; hidden: string[]; now: number }
  | { do: 'sono'; workouts: string; sessions: W.SleepSession[]; days: DateKey[]; today: DateKey }
  | { do: 'protocolo'; data: string; now: number; actions: ProtocolAction[] };

const lines = (text: string) => text.split('\n');
const poolOf = (p: Pool): NamePool => ({ names: p.names, done: new Set(p.done), aliases: p.aliases });
const none = <T>(v: T | undefined) => v ?? null;

export function runTools(ask: ToolsAsk): unknown {
  switch (ask.do) {
    case 'pedido ia': {
      const data = JSON.parse(ask.data) as AppData;
      return { goal: suggestedGoal(data), days: trainingDaysOfActive(data), text: lines(buildAiPrompt(data, ask.options, new Date(ask.now))) };
    }
    case 'pedido converter': return lines(buildConvertPrompt(ask.text));
    case 'pedido revisao': {
      const data = JSON.parse(ask.data) as AppData;
      return lines(buildReviewPrompt(data, data.plans[ask.plan]!, { goal: ask.goal, notes: ask.notes }, new Date(ask.now)));
    }
    case 'revisao': {
      const plan = JSON.parse(ask.plan) as Plan, ai = parseAiPlan(ask.text);
      if (!ai) return { block: planBlock(plan), changes: null };
      let n = 0;
      const review = reviewChanges(plan, ai, { makeId: () => `novo-${++n}`, isCardioName });
      // `skip`: uma a cada tantas mudanças é recusada (0 = todas aprovadas)
      const made = applyReview(plan, review, new Set(review.changes.filter((_, i) => !ask.skip || (i + 1) % ask.skip).map(c => c.id)));
      return { block: planBlock(plan), changes: review.changes.map(c => ({ ...c, before: none(c.before?.id), after: none(c.after?.id), reason: none(c.reason) })), days: review.dayNames, plan: made.plan, skipped: made.skipped };
    }
    case 'buscar': return ask.queries.map(q => searchNames(q, ask.pool.names, 6, new Set(ask.pool.done), new Set(ask.pool.favorites), ask.pool.aliases));
    case 'digitado': {
      const typed = parseTypedWorkout(ask.text, poolOf(ask.pool));
      const w = typedWorkout(typed, { id: 'digitado', date: ask.date, time: ask.time, minutes: ask.minutes, title: ask.title });
      return { lines: typed.map(l => ({ text: l.text, typed: l.typed, matched: l.matched, problem: none(l.problem), read: l.entry ? describeTyped(l.entry) : null, short: l.entry ? describeEntry(l.entry) : null })), workout: w };
    }
    case 'relogio': return watch(ask);
    case 'sono': {
      const workouts = JSON.parse(ask.workouts) as Workout[], byDay = sleepByDay(ask.sessions, ask.days);
      return {
        nights: ask.days.map(d => { const n = W.nightOf(ask.sessions, d); return n && { ...n, text: W.durationText(n.asleepMin), score: W.sleepScore(n.asleepMin) }; }),
        trend: summarize([...byDay.values()]), workouts: sleepVsWorkout(workouts, byDay, ask.today)
      };
    }
    case 'protocolo': return protocol(ask);
  }
}

// ---------- relógio ----------

function watch(ask: Extract<ToolsAsk, { do: 'relogio' }>): unknown {
  const workouts = JSON.parse(ask.workouts) as Workout[], now = new Date(ask.now), bpm = ask.samples.map(([, b]) => b);
  const data = { activities: Object.fromEntries(ask.activities.map(a => [a.id, a])), sync: { changed: {}, deleted: {} } } as unknown as AppData;
  const texts = (h: W.WorkoutHeart | null) => h && { ...h, text: W.heartText(h) };
  return {
    targets: W.heartTargets(workouts, ask.sessions, now), waiting: W.workoutsNeedingHeart(workouts, now).map(w => w.id),
    hearts: workouts.map(w => { const win = W.workoutWindow(w); return win && texts(W.heartSummary(ask.samples, win.start, win.end)); }),
    totals: texts(W.heartFromTotals({ count: bpm.length, avg: bpm.length ? bpm.reduce((a, b) => a + b, 0) / bpm.length : null, max: bpm.length ? Math.max(...bpm) : null, min: bpm.length ? Math.min(...bpm) : null })),
    activities: W.watchActivities(ask.sessions, data, new Set(ask.hidden), now), plan: W.hcWritePlan(workouts, ask.written, now),
    off: workouts.map(w => { const d = { ...data, workouts: [w] }; return [true, false].map(off => W.setHeartOff(d, w.id, off, now).data.workouts[0]); })
  };
}

// ---------- protocolo ----------

const EMPTY = { sync: { changed: {}, deleted: {} } };

function step(data: AppData, [what, ...args]: ProtocolAction, now: Date): AppData {
  const today = toDateKey(now), id = args[0] as string;
  switch (what) {
    case 'salvar': return P.saveProtocol(data, args[0] as Protocol, now).data;
    case 'encerrar': return P.endProtocol(data, id, today, now).data;
    case 'reabrir': return P.reopenProtocol(data, id, today, now).data;
    case 'anteriores': return P.backfillDoses(data, id, today, now).data;
    case 'apagar': return P.deleteProtocol(data, id, now).data;
    case 'frasco': return setStock(data, id, args[1] as string, args[2] === null ? null : { amount: args[2] as number, since: args[3] as string }, now).data;
    case 'dose': return P.logDose(data, args[0] as P.DoseInput, now, today).data;
    case 'corrigir dose': { const { protocolId: _p, itemId: _i, slot: _s, id: dose, ...patch } = args[0] as P.DoseInput; return P.updateDose(data, dose, patch, now, today).data; }
    case 'apagar dose': return P.deleteDose(data, id, now).data;
    case 'diario': return P.addHealthEntry(data, args[0] as HealthEntry, now, today).data;
    case 'corrigir diario': return P.updateHealthEntry(data, args[0] as HealthEntry, now, today).data;
    case 'apagar diario': return P.deleteHealthEntry(data, id, now).data;
    case 'limpar': return P.clearProtocolData(data, now).data;
    default: throw new Error(`ação "${what}"`);
  }
}

/** Milionésimos bastam para a curva: a potência muda no último algarismo entre o JavaScript e o Java. */
const short = (n: number) => Math.round(n * 1e6) / 1e6;

function protocol(ask: Extract<ToolsAsk, { do: 'protocolo' }>): unknown {
  const now = new Date(ask.now), today = toDateKey(now);
  let data = { ...EMPTY, ...JSON.parse(ask.data) } as AppData;
  const steps = ask.actions.map(a => {
    const next = step({ ...data, ...EMPTY }, a, now), done = next.sync !== EMPTY.sync;
    data = next;
    return done ? { changed: Object.keys(next.sync.changed).sort(), deleted: Object.keys(next.sync.deleted).sort() } : null;
  });
  const due = (d: P.DueDose) => `${d.date} ${d.protocol.id} ${d.item.id} ${P.slotLabel(d.slot, d.of)} ${d.taken?.id ?? '-'}`;
  const curve = (p: Protocol, item: Protocol['items'][number], mode: 'plan' | 'logged') => {
    const c = estimateCurve(data, p, item, mode, now);
    return c && {
      now: c.now, lastDose: c.lastDose === null ? null : short(c.lastDose), doses: c.doses, steadyWeeks: c.steadyWeeks, max: short(c.max), count: c.points.length,
      points: c.points.filter((_, i) => i % 60 === 0).map(x => [short(x.t), short(x.value)]), weeks: c.weeks.filter((_, i) => i % 4 === 0).map(w => [w.week, w.start, short(w.max), short(w.min)])
    };
  };
  const stock = (p: Protocol, item: Protocol['items'][number]) => {
    const s = itemStock(data, p, item, today);
    if (!s || s.stale) return s && { stale: true };
    const { stock: { amount, unit }, ...rest } = s;
    return { ...rest, used: short(s.used), left: short(s.left), perDose: short(s.perDose), text: `${stockText(s.left, unit)} de ${stockText(amount, unit)}` };
  };
  const routes: DoseRoute[] = ['im', 'sc', 'oral'];
  return {
    steps, protocols: data.protocols ?? {}, doses: data.doses ?? {}, health: data.healthLog ?? {},
    today: P.dosesDue(data, today).map(due), next: P.upcomingDoses(data, today).map(d => [d.date, d.doses.length]), missed: P.missedDoses(data, today).map(due),
    each: Object.values(data.protocols ?? {}).map(p => {
      const { end, ...status } = P.protocolStatus(p, today);
      return {
        ...status, end: none(end), active: P.isActive(p, today), next: P.isFuture(p, today), reopen: P.canReopen(p, today), adherence: P.adherence(data, p, today), pending: P.pendingBefore(data, p, today),
        items: p.items.map(i => ({ line: P.itemLine(i), unit: stockUnit(i), convert: none(inStockUnit(i.dose, i.unit, i, 'ml')), stock: stock(p, i), half: i.halfLifeHours ? halfLifeText(i.halfLifeHours) : null, plan: curve(p, i, 'plan'), logged: curve(p, i, 'logged') }))
      };
    }),
    sites: routes.map(r => none(P.nextSite(data, r))), last: routes.map(r => none(P.lastSite(data, r)?.id)), pressure: none(P.lastPressure(data)?.id), high: P.lastPressure(data) ? P.pressureHigh(P.lastPressure(data)!.pressure!) : null,
    exams: P.examMarkers(data).map(m => ({ ...m, previous: none(m.previous) })), exam: (({ last, due: when, ...rest }) => ({ ...rest, last: none(last), due: none(when) }))(P.examSchedule(data, today)), symptoms: P.recentSymptoms(data, today),
    reminders: doseRemindersFor(data, now).map(r => ({ ...r, at: r.at.getTime() })), summary: lines(P.doctorSummary(data, today))
  };
}

// ---------- os pedidos ----------

const cardioIn = (names: readonly string[]) => [...new Set(names)].filter(isCardioName);

export function askTyped(text: string, pool: Pool, when: { date: DateKey; time: string; minutes: number; title: string }): ToolsAsk {
  const names = parseTypedWorkout(text, poolOf(pool)).flatMap(l => l.entry?.name ?? [`${l.typed.charAt(0).toUpperCase()}${l.typed.slice(1)}`]);
  return { do: 'digitado', text, pool, cardio: cardioIn([...pool.names, ...names]), ...when };
}

export const askReview = (plan: Plan, text: string, skip: number): ToolsAsk =>
  ({ do: 'revisao', plan: JSON.stringify(plan), text, cardio: cardioIn(text.split(/[|\n]/).map(t => t.trim())), skip });

/** Um treino feito, escrito como a pessoa digitaria. */
const typedBack = (w: Workout) => w.entries.map(e => {
  const sets = e.sets.filter(s => s.kind === 'work');
  return e.mode === 'cardio' ? `${e.name} ${e.cardio?.minutes ?? 0}min` : `${e.name} ${sets.map(s => `${s.reps}`).join('/')}${e.mode === 'time' ? 's' : ''} ${sets.map(s => String(s.weight).replace('.', ',')).join('/')}kg`;
}).join('\n');

const RECENT = 6;
const HOUR = 3_600_000;

/**
 * Com os dados de verdade. O cadastro de saúde não entra nos textos, e o protocolo não é comparado aqui: uma
 * diferença apareceria no relatório que a pessoa envia.
 */
export function usualTools(data: AppData, now: Date): ToolsAsk[] {
  const active = data.activePlanId ? data.plans[data.activePlanId] : undefined, workouts = data.workouts.slice(-RECENT), last = workouts.at(-1);
  const { profile, plans, activePlanId, settings } = data;
  const all = JSON.stringify({ profile: { ...profile, name: '', birthdate: '' }, plans, activePlanId, settings, workouts: data.workouts } satisfies AskData);
  const library = searchPool(Object.values(EXERCISE_LIBRARY).flat(), data.workouts);
  const pool: Pool = { names: library.names, done: [...library.done], favorites: settings.favorites ?? [], aliases: settings.aliases ?? {} };
  const day = Object.values(active?.days ?? {}).find(d => d.exercises.length > 1);
  // a resposta de uma IA que troca, corta e aumenta
  const changed = active && { ...active, days: Object.fromEntries((Object.entries(active.days) as [DayKey, Plan['days'][DayKey]][]).map(([k, d]) => [k, d === day ? { ...d, exercises: d.exercises.map((e, i) => (i ? { ...e, sets: e.sets + 1 } : { ...e, name: 'Exercício Novo' })) } : d])) } as Plan;
  const windows = workouts.flatMap(w => W.workoutWindow(w) ?? []);
  return [
    { do: 'pedido ia', data: all, options: { goal: 'hipertrofia', days: 4, minutes: 60, notes: '', includeHealth: false, includeCurrent: true }, now: now.getTime() },
    ...(active ? [{ do: 'pedido revisao', data: all, plan: active.id, goal: 'forca', notes: '', now: now.getTime() } as const, askReview(active, planBlock(changed!).join('\n'), 2)] : []),
    ...(last ? [askTyped(typedBack(last), pool, { date: last.date, time: '18:30', minutes: 60, title: last.dayName ?? '' }), { do: 'buscar', queries: last.entries.flatMap(e => [normalizeExerciseName(e.name).split(' ')[0]!, e.name.slice(0, -2)]), pool } as const] : []),
    {
      do: 'relogio', workouts: JSON.stringify(workouts), sessions: windows.map((w, i) => ({ start: w.start - HOUR / 4, end: w.end + HOUR / 4, type: i % 2 ? 70 : 56, origin: 'relogio' })),
      samples: windows.flatMap(w => [0, 1, 2, 3].map((n): [number, number] => [w.start + n * 60_000, 100 + n * 7])), written: {}, activities: [], hidden: [], now: now.getTime()
    }
  ];
}
