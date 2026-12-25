// KT17: o que o Histórico mostra, já em texto. A página e a tela em Kotlin (History.kt) dizem o mesmo.
import { activitiesByMonth, activityLabel, durationText } from './activities';
import { isAssisted } from './assisted';
import { monthGrid } from './calendar';
import { fromDateKey, type DateKey, type WeekStart } from './dates';
import { formatNumber, plural, shortDate } from './format';
import { weekStartSetting, type Activity, type AppData, type Workout, type WorkoutEntry } from './model';
import { previousWorkSets, setTrends, type SetTrend } from './set-compare';
import { bestsBefore, recordLabel, trophiesFor } from './set-records';
import { historyByMonth } from './stats';
import { withoutWeekday } from './text';
import { heartText, type WorkoutHeart } from './watch';
import { originName } from './watch-origin';
import { describeEntry, entryMinutes, volumeOptions, workoutVolume, type VolumeOptions } from './workouts';

const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const monthTitle = (ym: string) => `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;

export interface HistoryMonth { month: string; heading: string; workouts: Workout[]; activities: Activity[] }

/** Do mês mais recente para o mais antigo. W10: um mês pode ter só atividades. */
export function historyMonths(data: Pick<AppData, 'workouts' | 'activities'>): HistoryMonth[] {
  const activities = activitiesByMonth(data), byMonth = new Map(historyByMonth(data.workouts).map(g => [g.month, g.workouts]));
  return [...new Set([...byMonth.keys(), ...activities.keys()])].sort().reverse().map(month => {
    const ws = byMonth.get(month) ?? [], acts = activities.get(month) ?? [];
    return { month, workouts: ws, activities: acts, heading: `${monthTitle(month)} · ${plural(ws.length, 'treino', 'treinos')}${acts.length ? ` · ${plural(acts.length, 'atividade', 'atividades')}` : ''}` };
  });
}

export const workoutTitle = (w: Workout) => withoutWeekday(w.dayName ?? '') || 'Treino';

/** "6 exercícios · 58 min · 7.250 kg". */
export function workoutMeta(w: Workout, opts?: VolumeOptions): string {
  const volume = workoutVolume(w, opts);
  return [
    plural(w.entries.length, 'exercício', 'exercícios'), w.durationMin ? `${formatNumber(w.durationMin)} min` : '', w.heart ? `${w.heart.avg} bpm de média` : '',
    volume ? `${formatNumber(volume)} kg` : '', w.deload ? 'deload' : '', w.light ? 'mais leve' : ''
  ].filter(Boolean).join(' · ');
}

export function entryText(e: WorkoutEntry): string {
  const minutes = entryMinutes(e);
  return `${describeEntry(e)}${minutes ? ` · ${minutes} min` : ''}`;
}

export interface SetLine { text: string; warmup: boolean; trend: SetTrend | null; /** O recorde da série, em palavras. */ record: string }

/**
 * V1 e W8: cada série com a seta contra o treino anterior (nunca um depois) e o troféu, como apareceram no treino.
 * Vazio quando não há seta nem troféu a mostrar.
 */
export function setLines(workouts: readonly Workout[], w: Workout, entry: WorkoutEntry, compare: boolean): SetLine[] {
  if (entry.mode === 'cardio') return [];
  const trends = compare ? setTrends(previousWorkSets(workouts, entry.key, w, entry.mode), entry.sets, entry.mode, isAssisted(entry.name)) : [];
  const trophies = trophiesFor(entry.sets.map(s => ({ ...s, done: true })), bestsBefore(workouts, entry.key, { id: w.id, date: w.date, ...(w.startedAt ? { startedAt: w.startedAt } : {}) }), entry.mode).kinds;
  if (!trends.some(Boolean) && !trophies.some(k => k.length)) return [];
  const unit = entry.mode === 'time' ? 's' : '';
  return entry.sets.map((s, i) => ({ text: `${formatNumber(s.weight)}×${s.reps}${unit}`, warmup: s.kind === 'warmup', trend: trends[i] ?? null, record: recordLabel(trophies[i] ?? []) }));
}

/** V2: "Série 2: pegada escorregou". */
export const setNotes = (entry: WorkoutEntry): string[] => entry.mode === 'cardio' ? [] : entry.sets.flatMap((s, i) => (s.note ? [`Série ${i + 1}: ${s.note}`] : []));

export const watchHeartText = (h: WorkoutHeart) => `Relógio: ${heartText(h)} (mín. ${h.min}, ${h.n} medidas${h.origin ? `, de ${originName(h.origin)}` : ''})`;

export const activityTitle = (a: Activity) => `${activityLabel(a)} · ${durationText(a.minutes)}`;
export const activityWhen = (a: Activity) => `${shortDate(a.date)}${a.note && a.kind !== 'outra' ? ` · ${a.note}` : ''}`;

const DAY_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
/** "4,2 t" a partir de uma tonelada, senão "850 kg". */
export const liftedText = (kg: number) => (kg >= 1000 ? `${formatNumber(Math.round(kg / 100) / 10)} t` : `${formatNumber(Math.round(kg))} kg`);

/** Um dia do calendário: `label` é o que o leitor de tela fala. */
export interface CalendarDay { date: DateKey; day: number; future: boolean; today: boolean; workouts: Workout[]; activities: Activity[]; title: string; metric: string; activity: string; label: string }
/** `back` e `forward`: se há mês para onde ir. Os dias de fora do mês vêm nulos. */
export interface CalendarMonth { title: string; summary: string; back: boolean; forward: boolean; letters: string[]; weeks: (CalendarDay | null)[][] }

/** Y22: o mês em dias, cada um com o treino e o volume, ou a duração quando não há carga. */
export function calendarMonth(data: { workouts: readonly Workout[]; activities: readonly Activity[] }, month: string, weekStart: WeekStart, today: DateKey, opts?: VolumeOptions): CalendarMonth {
  const grid = monthGrid(month, data, weekStart, today), thisMonth = today.slice(0, 7);
  const first = [...data.workouts, ...data.activities].reduce((min, x) => (x.date < min ? x.date : min), today).slice(0, 7);
  const lifted = (ws: readonly Workout[]) => ws.reduce((t, w) => t + workoutVolume(w, opts), 0);
  const done = grid.flat().flatMap(c => c.workouts), volume = lifted(done);
  return {
    title: monthTitle(month), summary: `${plural(done.length, 'treino', 'treinos')}${volume ? ` · ${liftedText(volume)}` : ''}`,
    back: month > first, forward: month < thisMonth, letters: grid[0]!.map(c => DAY_LETTER[fromDateKey(c.date).getDay()]!),
    weeks: grid.map(week => week.map(c => {
      if (!c.inMonth) return null;
      const { date, future, workouts: ws, activities } = c, day = Number(date.slice(8, 10)), kg = lifted(ws), min = ws.reduce((t, w) => t + (w.durationMin ?? 0), 0);
      const title = ws.length > 1 ? `${ws.length} treinos` : ws[0] ? workoutTitle(ws[0]) : '';
      const metric = kg ? liftedText(kg) : min ? `${formatNumber(min)} min` : '';
      const said = [`${day} de ${MONTH_NAMES[Number(month.slice(5, 7)) - 1]!.toLowerCase()}`, title, metric, ...activities.map(activityLabel)].filter(Boolean).join(', ');
      return {
        date, day, future, today: date === today, workouts: ws, activities, title, metric, activity: !ws.length && activities[0] ? activityLabel(activities[0]) : '',
        label: ws.length || activities.length ? said : `${said}, sem treino`
      };
    }))
  };
}

/** Um mês por linha, só os dias com algo, para o relatório do aparelho comparar com o Kotlin. */
export function calendarLines(data: AppData, today: DateKey): string[] {
  const start = weekStartSetting(data.settings), opts = volumeOptions(data);
  return historyMonths({ workouts: data.workouts }).map(({ month }) => {
    const c = calendarMonth({ workouts: data.workouts, activities: [] }, month, start, today, opts);
    return [c.title, c.summary, c.letters.join(''), `${c.back ? '<' : ''}${c.forward ? '>' : ''}`, ...c.weeks.flatMap((week, i) => week.flatMap((d, j) => (d?.workouts.length ? [`${i}.${j} ${d.label}`] : [])))].join(' | ');
  });
}

/** Tudo o que a tela mostra, para comparar com o Kotlin. */
export function historyView(data: AppData) {
  const opts = volumeOptions(data), compare = data.settings.compareSets ?? true;
  return historyMonths(data).map(m => ({
    heading: m.heading,
    workouts: m.workouts.map(w => ({
      id: w.id, title: workoutTitle(w), meta: workoutMeta(w, opts), heart: w.heart ? watchHeartText(w.heart) : null,
      entries: w.entries.map(e => ({ name: e.name, text: entryText(e), sets: setLines(data.workouts, w, e, compare), notes: setNotes(e) }))
    })),
    activities: m.activities.map(a => ({ title: activityTitle(a), when: activityWhen(a) }))
  }));
}

/** Um treino por linha, sem as anotações, para o relatório do aparelho comparar com o Kotlin. */
export const historyLines = (data: AppData): string[] => {
  const opts = volumeOptions(data);
  return historyMonths({ workouts: data.workouts }).flatMap(m => m.workouts.map(w => [
    m.heading, w.date, workoutTitle(w), workoutMeta(w, opts),
    ...w.entries.map(e => [e.name, entryText(e), ...setLines(data.workouts, w, e, true).map(s => `${s.warmup ? 'aq ' : ''}${s.text}${s.trend ? ` ${s.trend}` : ''}${s.record ? ` (${s.record})` : ''}`)].join(' / '))
  ].join(' | ')));
};
