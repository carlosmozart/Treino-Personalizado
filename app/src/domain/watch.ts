// Relógio pelo Health Connect (Android): o relógio (Redmi Watch, Mi Band, Galaxy Watch...) grava
// no Health Connect pelo app dele (Mi Fitness, Samsung Health...), e daqui o app lê batimentos,
// sono e passos, e grava o treino terminado (M50). Aqui ficam só as contas, sem tocar no aparelho.
import { addDays, toDateKey, type DateKey } from './dates';
import type { Activity, ActivityKind, AppData, Workout } from './model';
import type { ActionResult } from './actions';
import { key, touch } from './sync';

/** As partes do Health Connect que o app usa. */
/** 'history': ler o que tem mais de 30 dias antes da primeira permissão (só no Health Connect novo). */
export type HcKind = 'heart' | 'sleep' | 'steps' | 'exercise-read' | 'exercise-write' | 'history';
export const READ_KINDS: HcKind[] = ['heart', 'sleep', 'steps', 'exercise-read'];

/** Batimentos de um treino, do relógio. */
export interface WorkoutHeart {
  avg: number;
  max: number;
  min: number;
  /** Quantas medidas o relógio fez no intervalo (poucas: a média vale menos). */
  n: number;
  /** Duração da sessão de musculação gravada no relógio, quando os batimentos vieram dela. */
  watchMin?: number;
  /** O app que gravou as medidas no Health Connect (o pacote). */
  origin?: string;
}

/** Quantas medidas, no mínimo, para mostrar os batimentos de um treino. */
export const MIN_HEART_SAMPLES = 3;
/** Até quantos dias depois do treino o app ainda procura os batimentos (o relógio sincroniza depois). */
export const HEART_LOOKBACK_DAYS = 7;

/** O começo e o fim de um treino, em ms; sem o começo, não dá para cruzar com o relógio. */
export function workoutWindow(w: Pick<Workout, 'startedAt' | 'endedAt' | 'durationMin'>): { start: number; end: number } | null {
  const start = w.startedAt ? Date.parse(w.startedAt) : NaN;
  if (!Number.isFinite(start)) return null;
  let end = w.endedAt ? Date.parse(w.endedAt) : NaN;
  if (!Number.isFinite(end) && w.durationMin) end = start + w.durationMin * 60_000;
  if (!Number.isFinite(end) || end <= start || end - start > 6 * 3600_000) return null;
  return { start, end };
}

/** Média, máxima e mínima dos batimentos dentro do treino; null com poucas medidas. */
export function heartSummary(samples: readonly (readonly [number, number])[], start: number, end: number): WorkoutHeart | null {
  const bpm = samples.filter(([t, b]) => t >= start && t <= end && b > 25 && b < 250).map(([, b]) => Math.round(b));
  if (bpm.length < MIN_HEART_SAMPLES) return null;
  return {
    avg: Math.round(bpm.reduce((a, b) => a + b, 0) / bpm.length),
    max: Math.max(...bpm),
    min: Math.min(...bpm),
    n: bpm.length
  };
}

const formatKg = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Batimentos pelo total do Health Connect, quando a leitura um a um não traz nada. */
export function heartFromTotals(t: { count: number; avg: number | null; max: number | null; min: number | null }): WorkoutHeart | null {
  if (t.count < MIN_HEART_SAMPLES || t.avg === null || t.max === null || t.min === null) return null;
  return { avg: Math.round(t.avg), max: Math.round(t.max), min: Math.round(t.min), n: t.count };
}

/** "128 bpm de média · 161 máx." */
export function heartText(h: WorkoutHeart): string {
  return `${h.avg} bpm de média · ${h.max} máx.${h.watchMin ? ` · ${h.watchMin} min no relógio` : ''}`;
}

/** Tipos de sessão do Health Connect que são musculação (treino de força e levantamento de peso). */
export const STRENGTH_TYPES: readonly number[] = [70, 81];
/** Até quanto a sessão do relógio pode ficar longe do treino do app (antes ou depois) e ainda ser ele. */
export const WATCH_GAP_MS = 2 * 3600_000;

export interface WatchSession { start: number; end: number; type: number; origin: string }

/**
 * A sessão de musculação do relógio que é este treino: a que cruza o horário do app ou fica mais perto
 * dele (até 2 h), no mesmo dia. Quem anota as séries no fim tem no app só alguns minutos; o relógio
 * guarda o treino de verdade. As sessões gravadas por este app não contam; cada uma serve a um treino só.
 */
export function watchSessionFor(win: { start: number; end: number }, sessions: readonly WatchSession[], used: ReadonlySet<WatchSession> = new Set()): WatchSession | null {
  const day = (ms: number) => new Date(ms).toDateString();
  let best: { s: WatchSession; gap: number; overlap: number } | null = null;
  for (const s of sessions) {
    if (used.has(s) || s.origin.startsWith('com.treinopersonalizado.app') || !STRENGTH_TYPES.includes(s.type) || s.end <= s.start || s.end - s.start > 6 * 3600_000) continue;
    if (day(s.start) !== day(win.start) && day(s.end) !== day(win.end)) continue;
    const overlap = Math.min(s.end, win.end) - Math.max(s.start, win.start);
    const gap = overlap > 0 ? 0 : Math.max(s.start - win.end, win.start - s.end);
    if (gap > WATCH_GAP_MS) continue;
    if (!best || gap < best.gap || (gap === best.gap && overlap > best.overlap)) best = { s, gap, overlap };
  }
  return best?.s ?? null;
}

/**
 * Onde procurar os batimentos de cada treino recente: no horário da sessão do relógio, se houver,
 * senão no do app. Treino que já tem batimentos só pelo horário do app é refeito quando a sessão do
 * relógio aparece (ela chega quando o relógio sincroniza, às vezes depois).
 */
export function heartTargets(workouts: readonly Workout[], sessions: readonly WatchSession[], now: Date): { id: string; start: number; end: number; watchMin?: number }[] {
  const since = now.getTime() - HEART_LOOKBACK_DAYS * 86_400_000;
  const used = new Set<WatchSession>();
  const out: { id: string; start: number; end: number; watchMin?: number }[] = [];
  const recent = workouts.filter(w => w.source === 'app' && !w.heartOff)
    .map(w => ({ w, win: workoutWindow(w) }))
    .filter((x): x is { w: Workout; win: { start: number; end: number } } => !!x.win && x.win.end >= since && x.win.end <= now.getTime())
    .sort((a, b) => a.win.start - b.win.start);
  // a sessão de quem já tem os batimentos do relógio fica reservada (não vai para o outro treino do dia)
  for (const { w, win } of recent) {
    if (!w.heart?.watchMin) continue;
    const s = watchSessionFor(win, sessions, used);
    if (s) used.add(s);
  }
  for (const { w, win } of recent) {
    if (w.heart?.watchMin) continue;
    const s = watchSessionFor(win, sessions, used);
    if (s) { used.add(s); out.push({ id: w.id, start: s.start, end: s.end, watchMin: Math.round((s.end - s.start) / 60_000) }); }
    else if (!w.heart) out.push({ id: w.id, ...win });
  }
  return out;
}

/** Y51: quantos dias para trás o Início oferece registrar as atividades do relógio. */
export const WATCH_ACTIVITY_DAYS = 7;
/** Sessão mais curta que isso não vira atividade (um toque sem querer no relógio). */
export const MIN_WATCH_ACTIVITY_MIN = 5;

/** O tipo de sessão do Health Connect como atividade do app; o que não tem tipo próprio vira "Outra" com nome. */
const ACTIVITY_OF_TYPE: Record<number, { kind: ActivityKind; note?: string }> = {
  56: { kind: 'corrida' }, 57: { kind: 'corrida' }, 79: { kind: 'caminhada' }, 8: { kind: 'bicicleta' }, 9: { kind: 'bicicleta' },
  64: { kind: 'futebol' }, 73: { kind: 'natacao' }, 74: { kind: 'natacao' }, 16: { kind: 'danca' }, 11: { kind: 'luta' }, 44: { kind: 'luta' },
  83: { kind: 'yoga' }, 71: { kind: 'alongamento' },
  37: { kind: 'outra', note: 'Trilha' }, 48: { kind: 'outra', note: 'Pilates' }, 76: { kind: 'outra', note: 'Tênis' },
  25: { kind: 'outra', note: 'Elíptico' }, 53: { kind: 'outra', note: 'Remo' }, 54: { kind: 'outra', note: 'Remo' },
  68: { kind: 'outra', note: 'Escada' }, 69: { kind: 'outra', note: 'Escada' }, 36: { kind: 'outra', note: 'HIIT' }, 13: { kind: 'outra', note: 'Calistenia' }
};

/** A sessão do relógio como atividade do app (tipo e, em "Outra", o nome). */
export function sessionActivity(s: { type: number; title?: string | null }): { kind: ActivityKind; note?: string } {
  return ACTIVITY_OF_TYPE[s.type] ?? { kind: 'outra', note: s.title?.trim() || 'Atividade do relógio' };
}
/** A id da atividade que vem de uma sessão do relógio (a mesma em todo aparelho). */
export const watchActivityId = (s: { start: number; type: number }) => `relogio-${s.start}-${s.type}`;
/** A sessão foi gravada por este app (o treino que ele grava no Health Connect)? */
export const isOwnSession = (s: { origin: string }) => s.origin.startsWith('com.treinopersonalizado.app');

export interface WatchActivity { id: string; date: DateKey; kind: ActivityKind; minutes: number; note?: string; start: number }

/**
 * Y51: as atividades que o relógio gravou (corrida, caminhada, bicicleta...) e que ainda não estão no
 * app, para registrar com um toque. A id vem da sessão: registrada aqui ou em outro aparelho, não volta.
 * Ficam de fora a musculação (essa dá os batimentos do treino), as sessões deste app, as curtas demais,
 * as que a pessoa dispensou ou apagou depois de registrar, e as do dia em que ela já anotou o mesmo tipo à mão.
 */
export function watchActivities(sessions: readonly (WatchSession & { title?: string | null })[], data: Pick<AppData, 'activities' | 'sync'>, dismissed: ReadonlySet<string>, now: Date): WatchActivity[] {
  const today = toDateKey(now), since = addDays(today, -(WATCH_ACTIVITY_DAYS - 1));
  const mine = Object.values(data.activities ?? {}) as Activity[];
  const out: WatchActivity[] = [];
  for (const s of sessions) {
    if (isOwnSession(s) || STRENGTH_TYPES.includes(s.type)) continue;
    const minutes = Math.round((s.end - s.start) / 60_000);
    const date = toDateKey(new Date(s.start));
    if (minutes < MIN_WATCH_ACTIVITY_MIN || minutes > 600 || date < since || date > today) continue;
    const id = watchActivityId(s);
    if (data.activities?.[id] || data.sync.deleted[key.activity(id)] || dismissed.has(id)) continue;
    const as = sessionActivity(s);
    if (as.kind !== 'outra' && mine.some(a => a.date === date && a.kind === as.kind)) continue;
    if (out.some(o => o.id === id)) continue;
    out.push({ id, date, kind: as.kind, minutes, start: s.start, ...(as.note ? { note: as.note.slice(0, 80) } : {}) });
  }
  return out.sort((a, b) => b.start - a.start);
}

/**
 * Treinos recentes, com horário, ainda sem os batimentos: o app procura de novo até
 * HEART_LOOKBACK_DAYS depois (o relógio só passa os dados quando sincroniza com o celular).
 */
export function workoutsNeedingHeart(workouts: readonly Workout[], now: Date): Workout[] {
  const since = now.getTime() - HEART_LOOKBACK_DAYS * 86_400_000;
  return workouts.filter(w => !w.heart && !w.heartOff && w.source === 'app' && (() => { const win = workoutWindow(w); return !!win && win.end >= since && win.end <= now.getTime(); })());
}

/** Guarda os batimentos de um treino. */
export function setWorkoutHeart(data: AppData, id: string, heart: WorkoutHeart, now: Date): ActionResult {
  return changeWorkout(data, id, w => ({ ...w, heart }), now);
}

/** KT10: os batimentos não são deste treino (`off`): saem, e o app não os busca de novo até a pessoa pedir. */
export function setHeartOff(data: AppData, id: string, off: boolean, now: Date): ActionResult {
  return changeWorkout(data, id, w => {
    const { heart: _heart, heartOff: _off, ...rest } = w;
    return off ? { ...rest, heartOff: true } : rest;
  }, now);
}

function changeWorkout(data: AppData, id: string, change: (w: Workout) => Workout, now: Date): ActionResult {
  const i = data.workouts.findIndex(w => w.id === id);
  if (i < 0) return { data, events: [] };
  const workouts = data.workouts.slice();
  workouts[i] = change(workouts[i]!);
  const draft: AppData = { ...data, workouts, sync: { changed: { ...data.sync.changed }, deleted: { ...data.sync.deleted } } };
  touch(draft, key.workout(id), now);
  return { data: draft, events: [] };
}

// ---- sono ----

export interface SleepSession { start: number; end: number; origin?: string; stages: [number, number, number][] }

/** Fases do Health Connect: acordado (1), fora da cama (3) e acordado na cama (7) não contam como sono. */
const AWAKE = new Set([1, 3, 7]);
const STAGE = { light: 4, deep: 5, rem: 6 } as const;

export interface SleepNight {
  /** 0 quando veio só o total (sem os horários). */
  start: number;
  end: number;
  /** Minutos dormindo (sem os acordados). */
  asleepMin: number;
  deepMin: number;
  remMin: number;
  lightMin: number;
}

const minutes = (a: number, b: number) => Math.max(0, Math.round((b - a) / 60_000));

/**
 * A noite que terminou no dia `date` (acordou entre 12 h da véspera e 18 h do dia): a sessão mais
 * longa, e os cochilos de fora. Sem fases, conta a sessão inteira como sono.
 */
export function nightOf(sessions: readonly SleepSession[], date: DateKey): SleepNight | null {
  const from = new Date(`${addDays(date, -1)}T12:00:00`).getTime();
  const to = new Date(`${date}T18:00:00`).getTime();
  const pick = sessions.filter(s => s.end > from && s.end <= to && s.end > s.start)
    .sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
  if (!pick) return null;
  const by = (stage: number) => pick.stages.filter(s => s[2] === stage).reduce((n, s) => n + minutes(s[0], s[1]), 0);
  const awake = pick.stages.filter(s => AWAKE.has(s[2])).reduce((n, s) => n + minutes(s[0], s[1]), 0);
  return {
    start: pick.start, end: pick.end,
    asleepMin: Math.max(0, minutes(pick.start, pick.end) - awake),
    deepMin: by(STAGE.deep), remMin: by(STAGE.rem), lightMin: by(STAGE.light)
  };
}

/** "7 h 12 min" */
export function durationText(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** Sugestão para o "Sono" do check-in (1 a 5) pelas horas dormidas. */
export function sleepScore(asleepMin: number): 1 | 2 | 3 | 4 | 5 {
  const h = asleepMin / 60;
  return h < 5 ? 1 : h < 6 ? 2 : h < 7 ? 3 : h < 8 ? 4 : 5;
}

// ---- gravar o treino (M50) ----

export interface HcWorkout { id: string; start: string; end: string; title: string; notes: string }

/** O treino como sessão de musculação: nome do dia e a lista do que foi feito. */
export function hcWorkout(w: Workout): HcWorkout | null {
  const win = workoutWindow(w);
  if (!win || !w.entries.length) return null;
  const lines = w.entries.map(e => {
    if (e.mode === 'cardio' && e.cardio) return `${e.name}: ${String(e.cardio.minutes).replace('.', ',')} min${e.cardio.km ? ` · ${String(e.cardio.km).replace('.', ',')} km` : ''}`;
    const sets = e.sets.filter(s => s.kind === 'work');
    if (!sets.length) return `${e.name}`;
    const top = sets.reduce((a, b) => (b.weight > a.weight ? b : a));
    return `${e.name}: ${sets.length} × ${top.reps}${top.weight > 0 ? ` · ${formatKg(top.weight)} kg` : ''}`;
  });
  return {
    id: w.id,
    start: new Date(win.start).toISOString(),
    end: new Date(win.end).toISOString(),
    title: (w.dayName?.trim() || 'Musculação').slice(0, 100),
    notes: lines.join('\n').slice(0, 1000)
  };
}

/** Assinatura do que foi gravado: muda quando o treino muda, para gravar de novo. */
export function hcSignature(h: HcWorkout): string {
  return `${h.start}|${h.end}|${h.title}|${h.notes}`;
}

/** Até quantos dias para trás o app grava os treinos no Health Connect. */
export const WRITE_LOOKBACK_DAYS = 30;

/**
 * O que gravar e o que apagar: treinos do app nos últimos WRITE_LOOKBACK_DAYS que mudaram desde a
 * última gravação, e os gravados antes que não existem mais ou não têm mais o que gravar.
 */
export function hcWritePlan(workouts: readonly Workout[], written: Readonly<Record<string, string>>, now: Date): { write: HcWorkout[]; remove: string[]; keep: Record<string, string> } {
  const since = toDateKey(new Date(now.getTime() - WRITE_LOOKBACK_DAYS * 86_400_000));
  const write: HcWorkout[] = [];
  const keep: Record<string, string> = {};
  for (const w of workouts) {
    if (w.source !== 'app' || w.date < since) { if (written[w.id]) keep[w.id] = written[w.id]!; continue; }
    const h = hcWorkout(w);
    if (!h) continue;
    const sig = hcSignature(h);
    keep[w.id] = sig;
    if (written[w.id] !== sig) write.push(h);
  }
  // o apagado e o que ficou sem horário ou sem exercício: a sessão antiga não pode sobrar lá
  const remove = Object.keys(written).filter(id => !(id in keep));
  return { write, remove, keep };
}
