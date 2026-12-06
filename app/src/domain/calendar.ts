// Y22: o histórico como calendário do mês; cada dia com o treino, o volume ou a duração.
import { addDays, weekStartOf, type DateKey, type WeekStart } from './dates';
import type { Activity, Workout } from './model';

export interface CalendarCell {
  date: DateKey;
  /** Dia do mês mostrado (os de fora completam a primeira e a última semana). */
  inMonth: boolean;
  future: boolean;
  workouts: Workout[];
  activities: Activity[];
}

/** "2026-12" + delta meses. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y! * 12 + (m! - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Semanas do mês (de 4 a 6), começando no dia escolhido em Perfil › Avisos e semana. */
export function monthGrid(month: string, data: { workouts: readonly Workout[]; activities?: readonly Activity[] }, weekStart: WeekStart, today: DateKey): CalendarCell[][] {
  const first = `${month}-01`;
  const next = `${shiftMonth(month, 1)}-01`;
  const byDay = new Map<DateKey, Workout[]>();
  for (const w of data.workouts) if (w.date >= first && w.date < next) byDay.set(w.date, [...(byDay.get(w.date) ?? []), w]);
  const acts = new Map<DateKey, Activity[]>();
  for (const a of data.activities ?? []) if (a.date >= first && a.date < next) acts.set(a.date, [...(acts.get(a.date) ?? []), a]);
  const weeks: CalendarCell[][] = [];
  for (let day = weekStartOf(first, weekStart); day < next; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const date = addDays(day, i);
      const inMonth = date >= first && date < next;
      return { date, inMonth, future: date > today, workouts: inMonth ? byDay.get(date) ?? [] : [], activities: inMonth ? acts.get(date) ?? [] : [] };
    }));
  }
  return weeks;
}
