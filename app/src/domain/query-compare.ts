// KT15.1: as consultas de Início e Progresso num formato só, para comparar com o motor em Kotlin
// (QueryAnswers.kt responde igual). Os casos de contrato usam o mesmo formato.
import { groupOf } from '../data/exercise-library';
import { goalProgress, weightTrend } from './body-goal';
import { toDateKey } from './dates';
import { calendarLines, historyLines } from './history-view';
import { exerciseOutlook } from './exercise-outlook';
import { liftBalance, bestLifts } from './lift-balance';
import type { AppData, WorkoutSet } from './model';
import { recapsFor } from './recap';
import { muscleRecovery } from './recovery';
import { heatmap, historyByMonth, muscleBalance, statsSummary, untrainedGroups, weeklyVolume } from './stats';
import { statsLines } from './stats-view';
import { recordIndex } from './strength';
import { repRecords, strengthLevel, type Lift } from './strength-levels';
import { normalizeExerciseName } from './text';
import { mostRoom, weeklySets } from './weekly-sets';
import { weightPace } from './weight-pace';
import { workoutCalories } from './workouts';
import { yearReview, yearsWithWorkouts } from './year-review';

export type QueryAnswers = Record<string, unknown>;

/** O grupo de cada exercício do histórico: a biblioteca ainda mora só na página. */
export function groupsOf(data: Pick<AppData, 'workouts' | 'settings'>): Record<string, string> {
  const names = data.workouts.flatMap(w => w.entries.map(e => e.name));
  return Object.fromEntries(names.flatMap(name => {
    const group = groupOf(name, data.settings.customExercises);
    return group ? [[normalizeExerciseName(name), group]] : [];
  }));
}

const two = (n: number) => String(n).padStart(2, '0');
const minuteOf = (iso: string) => {
  const d = new Date(iso);
  return `${toDateKey(d)} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const setOf = (s: WorkoutSet) => [s.reps, s.weight];

export function queryAnswers(data: AppData, now: Date): QueryAnswers {
  const { workouts, profile } = data, today = toDateKey(now), body = profile.weightKg ?? 0;
  const keys = [...new Set(workouts.flatMap(w => w.entries.map(e => e.key)))];
  const records = recordIndex(workouts), totals = statsSummary(data, now), weeks = weeklySets(data, now), goal = profile.weightGoal;
  const progress = goal ? goalProgress(goal.startWeight, body, goal.targetWeight) : null, pace = weightPace(profile.weighIns, today, goal);
  return {
    recuperacao: muscleRecovery(data, now).map(r => ({ group: r.group, percent: r.pct, status: r.status, ready: r.readyAt && minuteOf(r.readyAt), last: r.lastDate })),
    // as sequências são das recompensas (KT15.4)
    numeros: { workouts: totals.totalWorkouts, month: totals.thisMonth, weight30d: totals.weight30d },
    mapa: heatmap(data, now).map(week => `${week[0]!.date} ${week.map(c => (c.future ? '-' : c.level)).join('')}`),
    grupos: muscleBalance(data, now).map(g => `${g.group} ${g.sets}`),
    'sem treino': untrainedGroups(data, now),
    'volume da semana': weeklyVolume(data, now),
    meses: historyByMonth(workouts).map(m => `${m.month}: ${m.workouts.map(w => w.id).join(' ')}`),
    'series da semana': weeks.map(w => `${w.group} ${w.sets}/${w.target.min}-${w.target.max} ${w.status} ${w.missing}`),
    'mais espaco': mostRoom(weeks)?.group ?? null,
    resumos: recapsFor(data, now).map(r => ({ kind: r.kind, from: r.from, to: r.to, label: r.label, workouts: r.workouts, days: r.days, volume: r.volume, records: r.records, top: r.topGroup })),
    retrospectiva: yearsWithWorkouts(workouts).map(year => {
      const r = yearReview(data, year, now), s = r.signature, b = r.biggestRecord;
      return {
        year, workouts: r.workouts, days: r.days, hours: r.hours, tons: r.tons, tonsLike: r.tonsLike, signature: s && [s.name, s.sessions, s.sets, s.group], records: r.records,
        biggestRecord: b && [b.name, b.weight, b.reps], weekday: r.favoriteWeekday, part: r.favoritePart, month: r.bestMonth && [r.bestMonth.name, r.bestMonth.workouts],
        weight: r.weight && [r.weight.from, r.weight.to, r.weight.change], title: r.personality.title, text: r.personality.text
      };
    }),
    historico: historyLines(data),
    calendario: calendarLines(data, today),
    estatisticas: statsLines(data, now),
    recordes: workouts.map(w => w.entries.map(e => records(w, e).join('+')).join('|')),
    repeticoes: keys.map(key => ({ key, marks: repRecords(workouts, key) })),
    exercicio: keys.map(key => {
      const o = exerciseOutlook(workouts, key);
      return o && {
        key, last: o.last.date, set: setOf(o.last.set), mode: o.last.mode, before: o.before && [setOf(o.before.set), o.before.trend],
        label: o.record.label, recordDate: o.record.date, record: setOf(o.record.set)
      };
    }),
    niveis: (Object.entries(bestLifts(workouts, '')) as [Lift, number][]).map(([lift, kg]) => {
      const l = strengthLevel(lift, kg, body, profile.sex);
      return { lift, kg, level: l && [l.level, l.ratio, l.next?.kg ?? null] };
    }),
    equilibrio: liftBalance(workouts, today).map(p => ({ a: p.a, b: p.b, aKg: p.aKg, bKg: p.bKg, weaker: p.weaker, gap: p.gap, text: p.text })),
    meta: progress && { percent: progress.percent, maintenance: progress.maintenance, remaining: progress.remaining, marks: progress.checkpoints.map(c => [c.percent, c.weight, c.reached]) },
    ritmo: pace && [pace.kgPerWeek, pace.pctPerWeek, pace.status, pace.range, pace.weighIns],
    'tendencia do peso': weightTrend(profile.weighIns).map(w => [w.date, w.trend, w.trendCount]),
    calorias: workouts.map(w => {
      const c = workoutCalories(w, body, data.settings.restSeconds);
      return c && [c.kcal, c.measured, c.strengthMinutes];
    })
  };
}
