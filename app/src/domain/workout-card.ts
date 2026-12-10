// S9: o conteúdo do cartão do treino para compartilhar como imagem (o desenho fica na interface).
import { fromDateKey, weekdayName } from './dates';
import type { Workout, WorkoutEntry } from './model';
import { recordKinds } from './strength';
import { describeEntry, workoutVolume, workSets, type VolumeOptions } from './workouts';

export interface WorkoutCardLine {
  name: string;
  detail: string;
  record: string | null;
  /** Y35: cada série, para a imagem com todas as séries ("60 kg × 10", "45 s", "80 kg × 6 · falha"). */
  sets: string[];
}

export interface WorkoutCard {
  title: string;
  /** "quarta-feira, 22/10/2026" */
  date: string;
  /** Até 4 números grandes; só os que o treino tem. */
  stats: { label: string; value: string }[];
  lines: WorkoutCardLine[];
}

const n = (v: number) => Math.round(v).toLocaleString('pt-BR');

export function workoutCard(workouts: readonly Workout[], w: Workout, opts?: VolumeOptions): WorkoutCard {
  const d = fromDateKey(w.date);
  const date = `${weekdayName(w.date)}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const sets = w.entries.reduce((total, e) => total + workSets(e).length, 0);
  const volume = workoutVolume(w, opts);
  const lines = w.entries.map(e => {
    // no cartão, só "Recorde" (os tipos ficam no app); o nome do exercício precisa do espaço
    const records = recordKinds(workouts, w, e);
    return { name: e.name, detail: describeEntry(e).replace(' (registro antigo)', ''), record: records.length ? 'Recorde' : null, sets: setLabels(e) };
  });
  const stats = [
    w.durationMin ? { label: 'Minutos', value: n(w.durationMin) } : null,
    { label: w.entries.length === 1 ? 'Exercício' : 'Exercícios', value: n(w.entries.length) },
    sets ? { label: sets === 1 ? 'Série' : 'Séries', value: n(sets) } : null,
    volume ? { label: 'kg de volume', value: n(volume) } : null
  ].filter((s): s is { label: string; value: string } => !!s);
  return { title: w.dayName?.trim() || 'Treino', date, stats, lines };
}

const kg = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

/** Y35: o texto de cada série de trabalho (o cardio vira uma linha só). */
export function setLabels(e: WorkoutEntry): string[] {
  if (e.mode === 'cardio') return e.cardio ? [`${e.cardio.minutes} min${e.cardio.km ? ` · ${kg(e.cardio.km)} km` : ''}`] : [];
  if (e.aggregated) return [];
  return workSets(e).map(s => {
    const base = e.mode === 'time' ? `${s.reps} s` : s.weight > 0 ? `${kg(s.weight)} kg × ${s.reps}` : `${s.reps} ${s.reps === 1 ? 'rep' : 'reps'}`;
    const side = e.perSide && e.mode === 'reps' ? ' por lado' : '';
    const tags = [s.technique === 'drop' ? 'drop' : s.technique === 'restpause' ? 'rest-pause' : '', s.failure ? 'falha' : '', s.rpe ? `RPE ${kg(s.rpe)}` : ''].filter(Boolean);
    return `${base}${side}${tags.length ? ` · ${tags.join(' · ')}` : ''}`;
  });
}
