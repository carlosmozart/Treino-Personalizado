// KT15: o motor em Kotlin ao lado deste, com os dados de verdade, só para comparar: nada do que ele responde é
// usado no treino. Aqui se monta o pedido e as respostas deste lado; o do Android é o EngineCompare.kt.
import { DAY_KEYS, type DayKey } from './ai-plan';
import { fromDateKey, toDateKey, type DateKey } from './dates';
import { deloadSuggestion } from './deload-suggest';
import { loadSourceOf, type AppData, type LightKind, type WorkoutSet } from './model';
import { isCardioName } from '../data/exercise-library';
import { flat, runExchange, usualExchange, type ExchangeAsk } from './exchange-compare';
import { groupsOf, queryAnswers, type QueryAnswers } from './query-compare';
import { askedNames, PLAN_PARTS, runPlans, usualPlans, type PlanAnswer, type PlanAsk } from './plan-compare';
import { REWARD_PARTS, runRewards, usualRewards, type RewardAnswer, type RewardAsk } from './rewards-compare';
import { runSession, usualActions, type SessionAnswer, type SessionAsk } from './session-compare';
import { rotationTitle } from './rotation';
import { lightenSession, startSession } from './session-start';
import type { SessionSet } from './session-types';
import { bestE1rm, recordKinds } from './strength';
import { bestSet, compareWithLast, entryVolume, volumeOptions } from './workouts';

/** Abrir um treino do plano numa data, vendo só os primeiros `take` treinos do histórico. */
interface OpeningAsk { plan: string; day: DayKey; date: DateKey; take: number; light?: LightKind }
interface OpeningAnswer { sets: string[]; decision: { kind: string; weight: number; reps: number; text: string; days?: number; up?: number; down?: number } | null }
interface MeasureAnswer { volume: number; best: string | null; oneRepMax: number | null; records: string[]; trend: string | null }
export interface EngineAnswers {
  openings: OpeningAnswer[][];
  /** Um item por treino, com um por exercício. */
  measures: MeasureAnswer[][];
  deload: string | null;
  /** KT15.1: o que Início e Progresso mostram. */
  queries: QueryAnswers;
  /** KT15.3: o treino em andamento, do começo ao fim. */
  sessions: (SessionAnswer | null)[];
  /** KT15.4: calendário, XP, conquistas, desafios e modo RPG. */
  rewards: RewardAnswer[];
  /** KT15.4: montar e editar planos. */
  plans: PlanAnswer[];
  /** KT15.5: arquivos que entram e saem, cada resposta como texto JSON. */
  exchange: string[];
}
/** `now` em milissegundos: a hora conta na recuperação e na retrospectiva. */
export interface EngineAsk { data: object; today: DateKey; now: number; timeZone: string; openings: OpeningAsk[]; sessions: (SessionAsk & { take: number })[]; rewards: RewardAsk[]; plans: PlanAsk[]; exchange: ExchangeAsk[] }

/** Treinos passados que são abertos de novo, como se fosse o dia deles. */
const REPLAYS = 20;

/** "10x40 rpe8": repetições, carga e o que a série tem de diferente. */
export function writeSet(s: SessionSet | WorkoutSet): string {
  const flags = [
    s.kind === 'warmup' && 'aq', s.technique === 'drop' && 'drop', s.technique === 'restpause' && 'pausa', s.backoff && 'backoff',
    s.amrap ? 'plano' : s.failure && 'falha', 'auto' in s && s.auto && 'auto', s.rpe !== undefined && `rpe${s.rpe}`
  ].filter(Boolean);
  return [`${s.reps}x${s.weight}`, ...flags].join(' ');
}

/** Todos os nomes que aparecem nos planos. */
const planNames = (data: AppData) => [...new Set(Object.values(data.plans).flatMap(p => Object.values(p.days).flatMap(d => d.exercises.flatMap(e => [e.name, ...e.alternatives.map(a => a.name)]))))];

/** O pedido: os treinos do plano ativo hoje, normais e mais leves, e os últimos feitos, no dia deles. */
export function engineAsk(data: AppData, now: Date): EngineAsk {
  const today = toDateKey(now), active = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  const openings: OpeningAsk[] = [];
  if (active) for (const day of DAY_KEYS) if (active.days[day].exercises.length) {
    const base = { plan: active.id, day, date: today, take: data.workouts.length };
    openings.push(base, { ...base, light: 'carga' }, { ...base, light: 'series' });
  }
  data.workouts.forEach((w, i) => {
    if (i >= data.workouts.length - REPLAYS && w.planId && w.dayKey && data.plans[w.planId]?.days[w.dayKey].exercises.length) openings.push({ plan: w.planId, day: w.dayKey, date: w.date, take: i });
  });
  const hour = 18 * 3_600_000;
  const sessions = openings.filter(o => !o.light).map(o => {
    const plan = data.plans[o.plan]!, { exercises } = plan.days[o.day], reserve = exercises.findIndex(e => e.alternatives.length);
    return { plan: o.plan, day: o.day, take: o.take, ...(plan.rotation ? { name: rotationTitle(plan, o.day) } : {}), now: fromDateKey(o.date).getTime() + hour, actions: [...(reserve < 0 ? [] : [['trocar', reserve, exercises[reserve]!.alternatives[0]!.name] as const]), ...usualActions(exercises.length)] };
  });
  // os nomes que o roteiro pode abrir: o Android não tem a biblioteca
  const plans = usualPlans(data, now);
  const cardio = [...new Set([...planNames(data), ...data.workouts.flatMap(w => w.entries.map(e => e.name)), ...askedNames(plans)])].filter(isCardioName);
  const { profile: { weighIns, weightKg, sex, weightGoal }, workouts, settings } = data;
  return {
    data: { workouts, plans: Object.values(data.plans), settings: { ...settings, loadSource: loadSourceOf(settings) }, weighIns, weightKg, sex, ...(weightGoal ? { weightGoal } : {}), checkins: Object.keys(data.checkins), groups: groupsOf(data), cardio, ...(active ? { activePlanId: active.id } : {}), rewards: rewardData(data) },
    today, now: now.getTime(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, openings, sessions, rewards: usualRewards(data, now), plans, exchange: usualExchange(data, now)
  };
}

/** O que só o calendário e as recompensas leem. O nome e as anotações da pessoa ficam na página. */
function rewardData({ checkins, moves = {}, dayNotes = {}, extraDays = {}, activities = {}, water, gamification, rpg, profile: p }: AppData): object {
  return {
    checkins, moves, extraDays, water, gamification, ...(rpg ? { rpg } : {}), dayNotes: Object.fromEntries(Object.entries(dayNotes).map(([d, n]) => [d, { reason: n.reason }])),
    activities: Object.values(activities).map(a => ({ date: a.date })), birthdate: p.birthdate, activityLevel: p.activityLevel, waterGoalMl: p.waterGoalMl ?? null, checkpoints: p.weightGoal?.checkpoints ?? {}
  };
}

/** As respostas deste motor. */
export function engineAnswers(data: AppData, ask: EngineAsk): EngineAnswers {
  const opts = volumeOptions(data);
  return {
    openings: ask.openings.map(o => {
      const seen = { ...data, workouts: data.workouts.slice(0, o.take) };
      const s = startSession(seen, o.plan, o.day, fromDateKey(o.date), 'comparar')!;
      return (o.light ? lightenSession(s, o.light, data.settings) : s).exercises.map(({ sets, progression: p }) => ({
        sets: sets.map(writeSet), decision: p ? { kind: p.kind, weight: p.weight, reps: p.reps, text: p.reason, ...p.pause } : null
      }));
    }),
    measures: data.workouts.map(w => w.entries.map(e => {
      const best = bestSet(e);
      return { volume: entryVolume(e, opts, w.date), best: best && writeSet(best), oneRepMax: bestE1rm(e)?.value ?? null, records: recordKinds(data.workouts, w, e), trend: compareWithLast(data.workouts, w, e)?.trend ?? null };
    })),
    deload: deloadSuggestion(data, fromDateKey(ask.today))?.text ?? null,
    queries: queryAnswers(data, new Date(ask.now)),
    sessions: ask.sessions.map(s => runSession({ ...data, workouts: data.workouts.slice(0, s.take) }, s)),
    rewards: ask.rewards.map(r => runRewards(data, r)),
    plans: ask.plans.map(p => runPlans(data, p)),
    exchange: ask.exchange.map(x => JSON.stringify(runExchange(x)))
  };
}

export interface EngineDiff {
  /** Quantas respostas foram comparadas. */
  compared: number;
  /** Diferenças por tipo, sem nada da pessoa. */
  kinds: Record<string, number>;
  /** As primeiras, com o exercício e os dois resultados: só para o relatório que leva os treinos. */
  details: string[];
}

const DETAILS = 20;

export function compareEngines(data: AppData, ask: EngineAsk, ours: EngineAnswers, theirs: EngineAnswers): EngineDiff {
  const out: EngineDiff = { compared: 0, kinds: {}, details: [] };
  // a ordem dos campos não conta
  const text = (v: unknown): string => (Array.isArray(v) ? `[${v.map(text).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${k}: ${text(x)}`).join(', ')}}` : String(v));
  const same = (kind: string, where: string, a: unknown, b: unknown) => {
    out.compared++;
    if (text(a) === text(b)) return;
    out.kinds[kind] = (out.kinds[kind] ?? 0) + 1;
    if (out.details.length < DETAILS) out.details.push(`${kind} · ${where}: ${text(a)} | Kotlin: ${text(b)}`);
  };
  ask.openings.forEach((o, i) => {
    const names = data.plans[o.plan]!.days[o.day].exercises;
    ours.openings[i]!.forEach((mine, j) => {
      const other = theirs.openings?.[i]?.[j], where = `${o.date} ${o.day}${o.light ? ` leve (${o.light})` : ''} ${names[j]?.name}`;
      same('séries', where, mine.sets, other?.sets);
      same('decisão', where, mine.decision, other?.decision ?? null);
    });
  });
  ours.measures.forEach((list, i) => list.forEach((mine, j) => {
    const other = theirs.measures?.[i]?.[j], w = data.workouts[i]!;
    for (const [key, kind] of [['volume', 'volume'], ['best', 'melhor série'], ['oneRepMax', '1RM'], ['records', 'recordes'], ['trend', 'seta']] as const) {
      same(kind, `${w.date} ${w.entries[j]!.name}`, mine[key], other?.[key]);
    }
  }));
  ask.sessions.forEach((o, i) => {
    const mine = ours.sessions[i], other = theirs.sessions?.[i];
    for (const part of ['sessao', 'exercicios', 'marcas', 'respostas', 'treino'] as const) {
      const where = `${toDateKey(new Date(o.now))} ${o.day}`, a = [mine?.[part] ?? []].flat(), b = [other?.[part] ?? []].flat();
      if (a.length !== b.length) same(`treino: ${part}`, `${where}, quantos`, a.length, b.length);
      a.forEach((x, j) => same(`treino: ${part}`, `${where}, ${j + 1}º`, x, b[j]));
    }
  });
  const script = <P extends string>(label: string, mine: Record<P, string[]>, theirs: Record<P, string[]> | undefined, parts: readonly P[], i: number) => {
    for (const part of parts) {
      const a = mine[part], b = [theirs?.[part] ?? []].flat();
      if (a.length !== b.length) same(`${label}: ${part}`, `${i + 1}º roteiro, quantos`, a.length, b.length);
      a.forEach((x, j) => same(`${label}: ${part}`, `${i + 1}º roteiro, ${j + 1}º`, x, b[j]));
    }
  };
  ours.rewards.forEach((mine, i) => script('recompensas', mine, theirs.rewards?.[i], REWARD_PARTS, i));
  ours.plans.forEach((mine, i) => script('planos', mine, theirs.plans?.[i], PLAN_PARTS, i));
  ours.exchange.forEach((mine, i) => {
    const other = theirs.exchange?.[i], a = flat(JSON.parse(mine)), b = other === undefined ? {} : flat(JSON.parse(other));
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) same(`arquivos: ${ask.exchange[i]!.do}`, `${i + 1}º pedido, ${k}`, a[k], b[k]);
  });
  same('semana leve', ask.today, ours.deload, theirs.deload ?? null);
  for (const [kind, mine] of Object.entries(ours.queries)) {
    const other = theirs.queries?.[kind];
    if (!Array.isArray(mine)) { same(kind, ask.today, mine, other ?? null); continue; }
    const list = Array.isArray(other) ? other : [];
    same(kind, 'quantos', mine.length, list.length);
    mine.forEach((x, i) => same(kind, `${i + 1}º`, x, list[i]));
  }
  return out;
}

/** As linhas do relatório. */
export const engineLines = (d: EngineDiff): string[] => {
  const kinds = Object.entries(d.kinds);
  return [`${d.compared} respostas comparadas, ${kinds.reduce((n, [, k]) => n + k, 0)} diferentes${kinds.length ? `: ${kinds.map(([k, n]) => `${k} ${n}`).join(', ')}` : ''}`];
};
