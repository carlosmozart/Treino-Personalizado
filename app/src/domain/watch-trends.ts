// Sono e passos no Progresso: as contas sobre o que o relógio grava no Health Connect (as últimas
// semanas noite a noite e dia a dia) e o treino depois de noites curtas e boas. Nada disso fica nos
// dados do app: é lido do Health Connect quando o cartão abre.
import { addDays, type DateKey } from './dates';
import type { Workout } from './model';
import { nightOf, type SleepSession } from './watch';
import { withoutWeekday } from './text';
import { workoutVolume } from './workouts';

/** Quantos dias o cartão mostra. */
export const TREND_DAYS = 28;
/** Quanto do sono o app lê para comparar com os treinos. */
export const SLEEP_VS_WORKOUT_DAYS = 90;

/** Os dias do período, do mais antigo a hoje. */
export function trendDays(today: DateKey, days = TREND_DAYS): DateKey[] {
  return Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
}

/** O sono de cada noite (a que termina naquele dia), em minutos; null quando o relógio não gravou. */
export function sleepByDay(sessions: readonly SleepSession[], days: readonly DateKey[]): Map<DateKey, number | null> {
  return new Map(days.map(d => [d, nightOf(sessions, d)?.asleepMin ?? null]));
}

export interface TrendSummary { avg: number | null; count: number; best: number | null }

/** Média, quantos dias com dado e o maior valor; os dias sem dado não entram. */
export function summarize(values: readonly (number | null)[]): TrendSummary {
  const got = values.filter((v): v is number => v !== null && v > 0);
  if (!got.length) return { avg: null, count: 0, best: null };
  return { avg: Math.round(got.reduce((t, v) => t + v, 0) / got.length), count: got.length, best: Math.max(...got) };
}

export type SleepBand = 'curta' | 'media' | 'boa';
export const SLEEP_BANDS: readonly { id: SleepBand; label: string; test: (min: number) => boolean }[] = [
  { id: 'curta', label: 'Menos de 6 h', test: m => m < 360 },
  { id: 'media', label: 'De 6 a 7 h', test: m => m >= 360 && m < 420 },
  { id: 'boa', label: '7 h ou mais', test: m => m >= 420 }
];
/** Treinos com o sono da noite anterior que o cartão pede antes de comparar. */
export const MIN_SLEEP_WORKOUTS = 4;

export interface SleepVsWorkout {
  /** Treinos que entraram (com sono da noite antes e um "normal" para comparar). */
  n: number;
  bands: { id: SleepBand; label: string; n: number; change: number | null }[];
}

/**
 * O treino depois de cada faixa de sono: o volume de cada treino comparado ao normal do mesmo treino
 * do plano (a média dos outros com o mesmo nome nos últimos 180 dias, pelo menos dois), em %. Assim
 * um treino de pernas não é comparado com um de braço. Faixa com menos de 2 treinos fica sem número.
 */
export function sleepVsWorkout(workouts: readonly Workout[], sleep: ReadonlyMap<DateKey, number | null>, today: DateKey): SleepVsWorkout {
  const since = addDays(today, -180);
  const recent = workouts
    .filter(w => w.date >= since && w.date <= today)
    .map(w => ({ w, name: withoutWeekday(w.dayName ?? '').toLowerCase(), vol: workoutVolume(w) }))
    .filter(x => x.name && x.vol > 0);
  const byName = new Map<string, number[]>();
  for (const x of recent) byName.set(x.name, [...(byName.get(x.name) ?? []), x.vol]);
  const changes: { band: SleepBand; change: number }[] = [];
  for (const x of recent) {
    const min = sleep.get(x.w.date);
    if (min === undefined || min === null) continue;
    const others = byName.get(x.name)!;
    if (others.length < 3) continue; // ele e mais dois
    const normal = (others.reduce((t, v) => t + v, 0) - x.vol) / (others.length - 1);
    if (normal <= 0) continue;
    const band = SLEEP_BANDS.find(b => b.test(min))!.id;
    changes.push({ band, change: (x.vol / normal - 1) * 100 });
  }
  return {
    n: changes.length,
    bands: SLEEP_BANDS.map(b => {
      const got = changes.filter(c => c.band === b.id);
      return { id: b.id, label: b.label, n: got.length, change: got.length >= 2 ? Math.round(got.reduce((t, c) => t + c.change, 0) / got.length) : null };
    })
  };
}
