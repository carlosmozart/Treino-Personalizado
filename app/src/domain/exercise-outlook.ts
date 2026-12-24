// KT09: o que importa de um exercício em três linhas: como foi a última vez contra a anterior, o
// recorde e o que o plano pede na próxima. Usa as mesmas contas do resumo do treino e da tela do
// treino, para os números baterem.
import { DAY_KEYS, type DayKey } from './ai-plan';
import { addDays, fromDateKey, toDateKey, type DateKey } from './dates';
import { isAssisted } from './assisted';
import { beats, setText } from './load';
import { dayKeyOf, type AppData, type ExerciseMode, type Workout, type WorkoutSet } from './model';
import { rotationSlots, rotationState, isWorkoutSlot } from './rotation';
import { startSession } from './session-start';
import { normalizeExerciseName } from './text';
import { bestSet, compareWithLast, sessionsOf, type Trend } from './workouts';

export interface Outlook {
  last: { date: string; set: WorkoutSet; mode: ExerciseMode };
  /** A última contra a anterior do mesmo tipo; nulo quando não há com o que comparar. */
  before: { set: WorkoutSet; trend: Trend } | null;
  /** A melhor série de todas: o rótulo diz o que é melhor aqui (carga, tempo, ajuda ou repetições). */
  record: { label: string; date: string; set: WorkoutSet };
}

export function exerciseOutlook(workouts: readonly Workout[], key: string): Outlook | null {
  const done = sessionsOf(workouts, key).flatMap(({ workout, entry }) => {
    const set = entry.mode === 'cardio' ? null : bestSet(entry);
    return set ? [{ workout, entry, set }] : [];
  });
  const last = done.at(-1);
  if (!last) return null;
  const cmp = compareWithLast(workouts, last.workout, last.entry);
  // só o mesmo tipo de série se compara: segundos não batem repetições
  const record = done.filter(d => d.entry.mode === last.entry.mode).reduce((m, d) => (beats(d.set, m.set, d.entry) ? d : m));
  return {
    last: { date: last.workout.date, set: last.set, mode: last.entry.mode },
    before: cmp?.before ? { set: cmp.before, trend: cmp.trend } : null,
    record: {
      label: last.entry.mode === 'time' ? 'Maior tempo' : isAssisted(last.entry.name) ? 'Menor ajuda' : record.set.weight > 0 ? 'Maior carga' : 'Mais repetições',
      date: record.workout.date, set: record.set
    }
  };
}

export interface NextTime { dayName: string; text: string; reason: string | null }

/**
 * Os treinos do plano na ordem em que vêm, com a data de cada um. A data importa: a sugestão só olha os
 * treinos de dias anteriores, e com a de hoje o treino recém-feito ficava de fora.
 */
export function upcomingDays(data: AppData, now: Date): { day: DayKey; date: DateKey }[] {
  const plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  if (!plan) return [];
  const today = toDateKey(now);
  // hoje já treinado: o próximo é de amanhã em diante
  const first = data.workouts.some(w => w.date === today) ? 1 : 0;
  const state = rotationState(plan, data.workouts, today);
  if (state) {
    const slots = rotationSlots(plan);
    // na rotação a data é o mais cedo possível: um lugar da volta por dia, depois do descanso
    const start = [addDays(today, first), ...(state.restUntil ? [addDays(state.restUntil, 1)] : [])].sort().at(-1)!;
    return slots.map((_, i) => ({ day: slots[(state.nextIndex + i) % slots.length]!, date: addDays(start, i) }))
      .filter((s): s is { day: DayKey; date: DateKey } => isWorkoutSlot(s.day));
  }
  const from = DAY_KEYS.indexOf(dayKeyOf(now)) + first;
  return DAY_KEYS.map((_, i) => ({ day: DAY_KEYS[(from + i) % 7]!, date: addDays(today, first + i) }));
}

/** O que o app vai sugerir para o exercício no próximo treino do plano que tem ele. */
export function nextTime(data: AppData, key: string, now: Date): NextTime | null {
  const plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  const next = plan && upcomingDays(data, now).find(({ day }) => plan.days[day]?.exercises.some(e => normalizeExerciseName(e.name) === key));
  if (!plan || !next) return null;
  const session = startSession(data, plan.id, next.day, fromDateKey(next.date), 'proxima-vez');
  const ex = session?.exercises.find(e => e.key === key && e.mode !== 'cardio');
  const sets = ex?.sets.filter(s => s.kind === 'work') ?? [];
  if (!session || !ex || !sets.length) return null;
  const texts = [...new Set(sets.map(s => setText(ex, s)))];
  return {
    dayName: session.dayName,
    text: texts.length === 1 ? `${sets.length}× ${texts[0]}` : texts.join(', '),
    reason: ex.progression?.reason ?? null
  };
}
