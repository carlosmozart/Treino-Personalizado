// M29 e V15: recuperação de cada grupo muscular, pelo que foi treinado e há quantas horas.
// Estimativa simples, para orientar (não é medida do corpo): cada treino deixa o grupo cansado na
// proporção das séries feitas, e o cansaço some em linha reta até o grupo voltar ao normal. Grupos
// grandes levam mais tempo; muitas séries, mais ainda. O exercício conta um pouco para os grupos
// que ajudam (supino puxa o tríceps; remada, o bíceps).
import { groupOf } from '../data/exercise-library';
import { addDays, fromDateKey, toDateKey } from './dates';
import type { AppData, Workout } from './model';
import { workSets } from './workouts';

/** Horas para voltar ao normal depois de um treino "cheio" (REFERENCE_SETS séries) do grupo. */
const BASE_HOURS: Record<string, number> = {
  Peito: 60, Costas: 60, 'Pernas (Quadríceps)': 72, 'Pernas (Posterior/Glúteo)': 72,
  Ombro: 48, 'Bíceps': 48, 'Tríceps': 48, Panturrilha: 36, 'Abdômen / Core': 36
};
export const RECOVERY_GROUPS = Object.keys(BASE_HOURS);
/** Séries de um treino "cheio" de um grupo. */
const REFERENCE_SETS = 10;
/** Quanto um exercício cansa os grupos que ajudam. */
const HELPERS: Record<string, Record<string, number>> = {
  Peito: { 'Tríceps': 0.5, Ombro: 0.3 },
  Costas: { 'Bíceps': 0.5 },
  Ombro: { 'Tríceps': 0.3 },
  'Pernas (Quadríceps)': { 'Pernas (Posterior/Glúteo)': 0.3 },
  'Pernas (Posterior/Glúteo)': { 'Pernas (Quadríceps)': 0.2 }
};
const H = 3_600_000;

export type RecoveryStatus = 'recuperado' | 'recuperando' | 'cansado';

export interface GroupRecovery {
  group: string;
  /** 0 a 100. */
  pct: number;
  status: RecoveryStatus;
  /** Quando volta a 100% (ISO), se ainda não voltou. */
  readyAt: string | null;
  /** Data do treino que mais pesa agora (o mais recente que ainda cansa). */
  lastDate: string | null;
}

/** Hora em que o treino terminou: a do fim, a da última série ou, sem nada, 19 h do dia. */
function endedAt(w: Workout): number {
  if (w.endedAt) return Date.parse(w.endedAt);
  const times = w.entries.flatMap(e => e.sets.map(s => (s.at ? Date.parse(s.at) : NaN))).filter(n => !Number.isNaN(n));
  if (times.length) return Math.max(...times);
  const d = fromDateKey(w.date);
  d.setHours(19, 0, 0, 0);
  return d.getTime();
}

/** As séries de cada grupo no treino, já com a parte dos grupos que ajudam. */
function loadOf(w: Workout, data: Pick<AppData, 'settings'>): Map<string, number> {
  const out = new Map<string, number>();
  const add = (g: string, n: number) => out.set(g, (out.get(g) ?? 0) + n);
  for (const e of w.entries) {
    if (e.mode === 'cardio') continue;
    const g = groupOf(e.name, data.settings.customExercises);
    if (!g || !(g in BASE_HOURS)) continue;
    const sets = workSets(e).length || (e.aggregated ? 3 : 0);
    if (!sets) continue;
    add(g, sets);
    for (const [helper, share] of Object.entries(HELPERS[g] ?? {})) add(helper, sets * share);
  }
  return out;
}

/** Horas que o grupo leva para voltar depois de `sets` séries: de 60% a 150% da base. */
export function hoursFor(group: string, sets: number): number {
  const base = BASE_HOURS[group] ?? 48;
  return base * Math.min(1.5, Math.max(0.6, sets / REFERENCE_SETS));
}

/**
 * Recuperação de cada grupo agora. O cansaço de cada treino é sets ÷ REFERENCE_SETS (no máximo 1)
 * vezes o que ainda falta do tempo dele; os de treinos diferentes somam, até 100%.
 */
export function muscleRecovery(data: Pick<AppData, 'workouts' | 'settings'>, now: Date): GroupRecovery[] {
  const t = now.getTime();
  const since = addDays(toDateKey(now), -5);
  const fatigue = new Map<string, { value: number; until: number; last: string }>();
  for (const w of data.workouts) {
    if (w.date < since || w.date > toDateKey(now)) continue;
    const end = endedAt(w);
    if (end > t) continue;
    for (const [group, sets] of loadOf(w, data)) {
      const span = hoursFor(group, sets) * H;
      const left = 1 - (t - end) / span;
      if (left <= 0) continue;
      const cur = fatigue.get(group) ?? { value: 0, until: 0, last: '' };
      fatigue.set(group, {
        value: cur.value + Math.min(1, sets / REFERENCE_SETS) * left,
        until: Math.max(cur.until, end + span),
        last: w.date > cur.last ? w.date : cur.last
      });
    }
  }
  return RECOVERY_GROUPS.map(group => {
    const f = fatigue.get(group);
    const pct = f ? Math.max(0, Math.round((1 - Math.min(1, f.value)) * 100)) : 100;
    const status: RecoveryStatus = pct >= 90 ? 'recuperado' : pct >= 50 ? 'recuperando' : 'cansado';
    return { group, pct, status, readyAt: f && pct < 100 ? new Date(f.until).toISOString() : null, lastDate: f?.last ?? null };
  });
}

/** "hoje às 18h", "amanhã às 7h", "quinta às 9h". */
export function readyText(iso: string, now: Date): string {
  const d = new Date(iso);
  const h = `${d.getHours()}h`;
  const day = toDateKey(d), today = toDateKey(now);
  if (day === today) return `hoje às ${h}`;
  if (day === addDays(today, 1)) return `amanhã às ${h}`;
  return `${d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')} às ${h}`;
}

/** "de hoje", "de ontem", "de terça" */
function whenText(date: string, now: Date): string {
  const today = toDateKey(now);
  if (date === today) return 'de hoje';
  if (date === addDays(today, -1)) return 'de ontem';
  return `de ${fromDateKey(date).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')}`;
}

const lower = (g: string) => g.replace(/^Pernas \((.+)\)$/, '$1').replace('Abdômen / Core', 'abdômen').toLowerCase();

/**
 * V15: a dica do Início para o treino de hoje: os grupos do treino que ainda estão abaixo de 70%.
 * `null` quando está tudo pronto (ou quando o treino não tem grupos conhecidos).
 */
export function recoveryTip(recovery: readonly GroupRecovery[], groups: readonly string[], now: Date): string | null {
  const tired = recovery.filter(r => groups.includes(r.group) && r.pct < 70 && r.lastDate).sort((a, b) => a.pct - b.pct);
  if (!tired.length) return null;
  const names = tired.slice(0, 2).map(r => lower(r.group));
  const list = names.length === 2 ? `${names[0]} e ${names[1]}` : names[0]!;
  const first = tired[0]!;
  const verb = tired.length > 1 ? 'ainda se recuperam' : 'ainda se recupera';
  return `${list[0]!.toUpperCase()}${list.slice(1)} ${verb} do treino ${whenText(first.lastDate!, now)} (${first.pct}%). Dá para treinar; se sentir, vá mais leve.`;
}
