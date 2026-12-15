// O que a tela de Início mostra, calculado a partir dos dados (nada gravado).
import { extraTitle, extrasOn } from './date-extras';
import type { DayKey } from './ai-plan';
import { addDays, fromDateKey, toDateKey, weekStartOf, type DateKey, type WeekStart } from './dates';
import { goalProgress } from './body-goal';
import { levelInfo, freeMealThreshold, type LevelInfo } from './gamification';
import { DAY_FULL_NAMES, dayKeyOf, weekStartSetting, type AppData, type Activity, type DayNote } from './model';
import { activitiesOn } from './activities';
import { moveOn, scheduledDay } from './reschedule';
import { rotationLetter, rotationState, rotationTitle } from './rotation';
import { daysPerWeekOf, streakOf, weekCheckins } from './rewards';
import { waterTargetMl } from './health';

const SHORT: Record<DayKey, string> = { SEG: 'S', TER: 'T', QUA: 'Q', QUI: 'Q', SEX: 'S', SAB: 'S', DOM: 'D' };

export interface WeekDay {
  date: DateKey;
  dayKey: DayKey;
  /** Letra do dia (S, T, Q...). */
  letter: string;
  dayOfMonth: number;
  trained: boolean;
  today: boolean;
  future: boolean;
  /** Dia com treino obrigatório no plano ativo. */
  planned: boolean;
  /** W10: atividades registradas no dia (corrida, sauna...). */
  activities: Activity[];
  /** S8: motivo anotado para o dia sem treino. */
  note: DayNote | null;
  /** M19: o treino saiu deste dia ('out') ou veio de outro ('in'). */
  moved: 'out' | 'in' | null;
  /** Y49: os treinos a mais marcados para o dia (nomes). */
  extras: string[];
}

function activePlan(data: AppData) {
  return data.activePlanId ? data.plans[data.activePlanId] : undefined;
}

/** Semana da data atual (N6), de segunda a domingo ou de domingo a sábado (M19). */
export function weekStrip(data: AppData, now: Date): WeekDay[] {
  const today = toDateKey(now);
  const start = weekStartOf(today, weekStartSetting(data.settings));
  const plan = activePlan(data);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const dayKey = dayKeyOf(fromDateKey(date));
    const fixed = plan && !plan.rotation ? plan : undefined;
    const sched = fixed ? scheduledDay(fixed, date, data.moves) : null;
    const move = fixed ? moveOn(fixed, date, data.moves) : null;
    const extras = plan ? extrasOn(data, plan.id, date).map(k => extraTitle(plan, k)) : [];
    return {
      date, dayKey, letter: SHORT[dayKey], dayOfMonth: Number(date.slice(8, 10)),
      trained: !!data.checkins[date], today: date === today, future: date > today,
      planned: (!!sched && !fixed!.days[sched].optional) || extras.length > 0,
      extras,
      note: data.dayNotes?.[date] ?? null,
      activities: activitiesOn(data, date),
      moved: move ? (move.day ? 'in' : 'out') : null
    };
  });
}

export type TodayCard =
  | { kind: 'no-plan' }
  /** Plano criado do zero, ainda sem nenhum exercício: o próximo passo é montar os treinos. */
  | { kind: 'empty-plan'; name: string }
  | { kind: 'in-progress'; title: string; setsDone: number; setsTotal: number }
  | { kind: 'workout'; dayKey: DayKey; title: string; focus: string; exercises: number; optional: boolean; doneToday: boolean;
      /** Rotação (R1): letra, treinos feitos na volta e tamanho da volta. */
      rotation?: { letter: string; done: number; total: number };
      /** M19: treino remarcado para hoje, vindo desta data. */
      movedFrom?: DateKey }
  /**
   * M35: no descanso, quando é o próximo treino. M19: `movedTo` quando o treino de hoje foi remarcado.
   * T14: `rotation` quando é o descanso da volta (dá para treinar mesmo assim).
   */
  | { kind: 'rest'; next: { dayKey: DayKey; title: string; inDays: number } | null; movedTo?: DateKey; rotation?: { letter: string } };

export function todayCard(data: AppData, now: Date, session: { dayName: string; exercises: { sets: { done: boolean }[] }[] } | null): TodayCard {
  if (session) {
    const sets = session.exercises.flatMap(e => e.sets);
    return { kind: 'in-progress', title: session.dayName, setsDone: sets.filter(s => s.done).length, setsTotal: sets.length };
  }
  const plan = activePlan(data);
  if (!plan) return { kind: 'no-plan' };
  if (!Object.values(plan.days).some(d => d.exercises.length > 0)) return { kind: 'empty-plan', name: plan.name };
  const rot = rotationState(plan, data.workouts, toDateKey(now));
  if (rot?.restToday) {
    // o próximo treino é no dia seguinte ao fim do descanso
    let inDays = 1;
    while (addDays(toDateKey(now), inDays) <= rot.restUntil!) inDays++;
    return { kind: 'rest', next: { dayKey: rot.next, title: rotationTitle(plan, rot.next), inDays }, rotation: { letter: rotationLetter(plan, rot.next) } };
  }
  if (rot) {
    const day = plan.days[rot.next];
    return {
      kind: 'workout', dayKey: rot.next, title: rotationTitle(plan, rot.next), focus: day.focus,
      exercises: day.exercises.length, optional: false, doneToday: !!data.checkins[toDateKey(now)],
      rotation: { letter: rotationLetter(plan, rot.next), done: rot.done, total: rot.total }
    };
  }
  const today = toDateKey(now);
  const move = moveOn(plan, today, data.moves);
  const dayKey = scheduledDay(plan, today, data.moves);
  if (dayKey) {
    const day = plan.days[dayKey];
    return {
      kind: 'workout', dayKey, title: day.name.replace(/\s*\(opcional\)\s*$/i, '') || dayKey, focus: day.focus,
      exercises: day.exercises.length, optional: day.optional, doneToday: !!data.checkins[today],
      ...(move?.from ? { movedFrom: move.from } : {})
    };
  }
  const movedTo = move?.to ? { movedTo: move.to } : {};
  for (let inDays = 1; inDays <= 7; inDays++) {
    const k = scheduledDay(plan, addDays(today, inDays), data.moves);
    if (k) return { kind: 'rest', next: { dayKey: k, title: plan.days[k].name.replace(/\s*\(opcional\)\s*$/i, '') || k, inDays }, ...movedTo };
  }
  return { kind: 'rest', next: null, ...movedTo };
}

export interface ProgressCard {
  streak: number;
  longestStreak: number;
  weekDone: number;
  weekTarget: number;
  /** Treinos que faltam na semana para liberar a refeição livre (0 = liberada). */
  freeMealMissing: number;
  freeMealUnlocked: boolean;
  totalWorkouts: number;
  level: LevelInfo;
}

/** Sequência, semana e nível (N8). */
export function progressCard(data: AppData, now: Date): ProgressCard {
  const today = toDateKey(now);
  const weekDone = weekCheckins(data, today);
  const target = daysPerWeekOf(data);
  const streak = streakOf(data, now);
  return {
    streak,
    longestStreak: Math.max(streak, data.gamification.longestStreak),
    weekDone,
    weekTarget: target,
    freeMealMissing: Math.max(0, freeMealThreshold(target) - weekDone),
    freeMealUnlocked: !!data.gamification.freeMealRewards[weekStartOf(today, weekStartSetting(data.settings))],
    totalWorkouts: data.workouts.length,
    level: levelInfo(data.gamification.totalXP)
  };
}

export interface WeightCard {
  current: number;
  date: DateKey;
  /** Variação desde a pesagem anterior. */
  delta: number | null;
  target: number | null;
  remaining: number | null;
  /** Progresso da meta em %, quando há meta com ponto de partida. */
  goalPercent: number | null;
  /** Indo na direção da meta (O6/M39: verde quando aproxima). */
  towardGoal: boolean | null;
  /** Últimas pesagens para o gráfico. */
  points: { date: DateKey; weight: number }[];
}

/** Peso (N7). Null sem nenhuma pesagem nem peso no cadastro. */
export function weightCard(data: AppData, maxPoints = 12): WeightCard | null {
  const p = data.profile;
  const weighIns = p.weighIns;
  const last = weighIns[weighIns.length - 1];
  const current = last?.weight ?? p.weightKg;
  if (!current) return null;
  const prev = weighIns.length > 1 ? weighIns[weighIns.length - 2]!.weight : null;
  const delta = prev === null ? null : Math.round((current - prev) * 10) / 10;
  const target = p.weightGoal?.targetWeight ?? p.targetWeightKg;
  const progress = p.weightGoal ? goalProgress(p.weightGoal.startWeight, current, p.weightGoal.targetWeight) : null;
  return {
    current,
    date: last?.date ?? '',
    delta,
    target: target ?? null,
    remaining: target ? Math.round(Math.abs(target - current) * 10) / 10 : null,
    goalPercent: progress ? Math.round(progress.percent) : null,
    towardGoal: target && delta !== null && delta !== 0 ? Math.abs(current - target) < Math.abs(current - delta - target) : null,
    points: weighIns.slice(-maxPoints)
  };
}

export interface WaterCard { ml: number; target: number; percent: number }

export function waterCard(data: AppData, now: Date): WaterCard | null {
  const target = waterTargetMl(data.profile.weightKg ?? 0, data.profile.activityLevel);
  if (!target) return null;
  const ml = data.water[toDateKey(now)] ?? 0;
  return { ml, target, percent: Math.min(100, Math.round((ml / target) * 100)) };
}

/**
 * S4: o próximo treino depois do de hoje. Na rotação, o próximo da volta; na semana fixa, o
 * próximo dia com treino a partir de amanhã.
 */
export function nextWorkoutAfterToday(data: AppData, now: Date): { title: string; when: string } | null {
  const plan = activePlan(data);
  if (!plan) return null;
  const rot = rotationState(plan, data.workouts, toDateKey(now));
  if (rot) {
    const after = rot.restUntil && rot.restUntil > toDateKey(now) ? `, depois de ${rot.restDays === 1 ? '1 dia' : `${rot.restDays} dias`} de descanso` : '';
    return { title: rotationTitle(plan, rot.next), when: `treino ${rotationLetter(plan, rot.next)} da rotação${after}` };
  }
  for (let inDays = 1; inDays <= 7; inDays++) {
    const k = scheduledDay(plan, addDays(toDateKey(now), inDays), data.moves);
    if (k) return { title: plan.days[k].name.replace(/\s*\(opcional\)\s*$/i, '') || DAY_FULL_NAMES[k], when: inDays === 1 ? 'amanhã' : `em ${inDays} dias` };
  }
  return null;
}

export interface WeekWeight { monday: DateKey; average: number; count: number; change: number | null }

/** M38: pesagens agrupadas por semana (de segunda), com a média e a variação da média anterior. */
export function weeklyWeights(weighIns: readonly { date: DateKey; weight: number }[], weekStart: WeekStart = 'seg'): WeekWeight[] {
  const byWeek = new Map<DateKey, number[]>();
  for (const w of weighIns) {
    const k = weekStartOf(w.date, weekStart);
    byWeek.set(k, [...(byWeek.get(k) ?? []), w.weight]);
  }
  const weeks = [...byWeek].sort(([a], [b]) => a.localeCompare(b)).map(([monday, ws]) => ({
    monday, count: ws.length, average: Math.round((ws.reduce((t, x) => t + x, 0) / ws.length) * 10) / 10
  }));
  return weeks.map((w, i) => ({ ...w, change: i ? Math.round((w.average - weeks[i - 1]!.average) * 10) / 10 : null }));
}
