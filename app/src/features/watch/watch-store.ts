// Relógio pelo Health Connect: lê o sono da noite, os passos de hoje e os batimentos dos treinos
// recentes, e grava os treinos terminados. Roda ao abrir o app, quando ele volta para a tela e
// quando os treinos mudam. Só no APK, e só com "Relógio" ligado em Perfil.
import { create } from 'zustand';
import { addDays, toDateKey } from '../../domain/dates';
import type { AppData } from '../../domain/model';
import {
  HEART_LOOKBACK_DAYS, heartFromTotals, heartSummary, heartTargets, hcWritePlan, nightOf, READ_KINDS, setWorkoutHeart, WATCH_ACTIVITY_DAYS,
  type HcKind, type SleepNight
} from '../../domain/watch';
import {
  hcDeleteWorkouts, hcExercises, hcHeartRate, hcHeartTotals, hcSleep, hcSleepTotals, hcStatus, hcSteps, hcWriteWorkout, healthConnectExists, type HcExercise, type HcStatus
} from '../../platform/health-connect';
import { useAppStore } from '../../store';

const WRITTEN_KEY = 'treino-hc-gravados';
/** Intervalo mínimo entre duas leituras automáticas. */
const MIN_GAP_MS = 5 * 60_000;
/** Folga para medidas gravadas com o fuso errado (horário à frente do relógio do celular). */
export const AHEAD_MS = 12 * 3600_000;

interface WatchState {
  status: HcStatus | null;
  granted: HcKind[];
  night: SleepNight | null;
  steps: number | null;
  /** Média de passos dos 7 dias antes de hoje (só os dias com passos). */
  stepsAvg: number | null;
  /** Batimentos das últimas 24 h: quantas medidas e a última (mostra que o relógio está chegando). */
  heart24h: { count: number; last: { bpm: number; at: number } | null; avg: number | null } | null;
  /** As sessões de atividade dos últimos dias (para registrar as do relógio e achar a musculação). */
  exercises: HcExercise[];
  /** O que deu errado na última leitura, com a mensagem do Health Connect. */
  errors: string[];
  /** Quando a última leitura terminou (ms). */
  at: number;
  busy: boolean;
  refresh(force?: boolean): Promise<void>;
}

/** Pedido de leitura que chegou com outra em andamento: roda de novo ao terminar. */
let again = false;

function readWritten(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(WRITTEN_KEY) ?? '{}') as Record<string, string>; } catch { return {}; }
}

export const useWatch = create<WatchState>((set, get) => ({
  status: null,
  granted: [],
  night: null,
  steps: null,
  stepsAvg: null,
  heart24h: null,
  exercises: [],
  errors: [],
  at: 0,
  busy: false,
  async refresh(force = false) {
    if (!healthConnectExists()) return;
    if (get().busy) { if (force) again = true; return; }
    if (!force && Date.now() - get().at < MIN_GAP_MS) return;
    const data = useAppStore.getState().data;
    const watch = data?.settings.watch;
    set({ busy: true });
    const errors: string[] = [];
    try {
      const { status, granted } = await hcStatus();
      set({ status, granted });
      if (!data || status !== 'available' || (!watch?.read && !watch?.write)) { set({ night: null, steps: null, stepsAvg: null, heart24h: null, exercises: [] }); return; }
      if (watch.read) await readAll(data, granted, set, errors);
      if (watch.write && granted.includes('exercise-write')) await writeAll(data, errors);
    } catch (e) {
      errors.push(`Health Connect: ${errorText(e)}`);
    } finally {
      set({ errors });
      set({ busy: false, at: Date.now() });
      if (again) { again = false; void get().refresh(true); }
    }
  }
}));

/** A mensagem do erro do plugin, com o código ("NO_PERMISSION"...). */
export function errorText(e: unknown): string {
  const o = (e && typeof e === 'object' ? e : {}) as { message?: unknown; code?: unknown };
  const msg = typeof o.message === 'string' && o.message ? o.message : String(e);
  return typeof o.code === 'string' && o.code ? `${msg} (${o.code})` : msg;
}

/** Cada parte lida à parte: uma falha não esconde as outras, e o erro fica à vista. */
async function part(name: string, errors: string[], fn: () => Promise<void>) {
  try { await fn(); } catch (e) { errors.push(`${name}: ${errorText(e)}`); }
}

async function readAll(data: AppData, granted: HcKind[], set: (s: Partial<WatchState>) => void, errors: string[]) {
  const now = new Date();
  const today = toDateKey(now);
  if (granted.includes('sleep')) await part('Sono', errors, async () => {
    const from = new Date(`${addDays(today, -1)}T12:00:00`).getTime();
    const sessions = await hcSleep(from, now.getTime() + AHEAD_MS);
    let night = nightOf(sessions, today);
    // a leitura um a um pode não trazer nada: o total do Health Connect traz os minutos
    if (!night) {
      const t = await hcSleepTotals(new Date(`${addDays(today, -1)}T18:00:00`).getTime(), Math.min(now.getTime(), new Date(`${today}T18:00:00`).getTime()));
      if (t.minutes > 0) night = { start: 0, end: 0, asleepMin: t.minutes, deepMin: 0, remMin: 0, lightMin: 0 };
    }
    set({ night });
  });
  if (granted.includes('steps')) await part('Passos', errors, async () => {
    const days = await hcSteps(addDays(today, -7), addDays(today, 1));
    const before = days.filter(d => d.date < today && d.count > 0);
    set({ steps: days.find(d => d.date === today)?.count ?? 0, stepsAvg: before.length ? Math.round(before.reduce((t, d) => t + d.count, 0) / before.length) : null });
  });
  // as sessões do relógio: viram atividade com um toque (Y51) e dão o horário da musculação
  let sessions: HcExercise[] = [];
  if (granted.includes('exercise-read')) await part('Atividades', errors, async () => {
    sessions = await hcExercises(now.getTime() - (Math.max(HEART_LOOKBACK_DAYS, WATCH_ACTIVITY_DAYS) + 1) * 86_400_000, now.getTime() + AHEAD_MS);
  });
  set({ exercises: sessions });
  if (granted.includes('heart')) await part('Batimentos', errors, async () => {
    // até 12 h à frente: um app que grava no fuso errado deixa as medidas "no futuro"
    const { samples } = await hcHeartRate(now.getTime() - 86_400_000, now.getTime() + AHEAD_MS);
    const last = samples[samples.length - 1];
    if (samples.length) set({ heart24h: { count: samples.length, last: last ? { bpm: Math.round(last[1]), at: last[0] } : null, avg: null } });
    else {
      const t = await hcHeartTotals(now.getTime() - 86_400_000, now.getTime() + AHEAD_MS);
      set({ heart24h: { count: t.count, last: null, avg: t.avg === null ? null : Math.round(t.avg) } });
    }
    // a sessão de musculação do relógio, quando houver, dá o horário de verdade do treino
    for (const target of heartTargets(data.workouts, sessions, now)) {
      const read = await hcHeartRate(target.start, target.end);
      let found = heartSummary(read.samples, target.start, target.end), origin = read.origins[0];
      if (!found) {
        const totals = await hcHeartTotals(target.start, target.end);
        found = heartFromTotals(totals);
        origin = totals.origins?.[0];
      }
      if (!found) continue;
      const heart = { ...found, ...(target.watchMin ? { watchMin: target.watchMin } : {}), ...(origin ? { origin } : {}) };
      useAppStore.getState().run((d, t) => setWorkoutHeart(d, target.id, heart, t));
    }
  });
}

async function writeAll(data: AppData, errors: string[]) {
  const written = readWritten();
  const plan = hcWritePlan(data.workouts, written, new Date());
  if (!plan.write.length && !plan.remove.length) return;
  const keep = { ...plan.keep };
  for (const w of plan.write) {
    try { await hcWriteWorkout(w, Date.now()); } catch (e) { delete keep[w.id]; errors.push(`Gravar treino: ${errorText(e)}`); } // tenta de novo na próxima
  }
  try { await hcDeleteWorkouts(plan.remove); } catch { for (const id of plan.remove) keep[id] = written[id]!; }
  localStorage.setItem(WRITTEN_KEY, JSON.stringify(keep));
}

/** As partes a pedir para o que está ligado. */
export function kindsFor(watch: { read?: boolean; write?: boolean } | undefined): HcKind[] {
  return [...(watch?.read ? READ_KINDS : []), ...(watch?.write ? (['exercise-write'] as HcKind[]) : [])];
}

/** Voltou do app do relógio: lê de novo na hora (ele acabou de gravar no Health Connect). */
let backFromWatchApp = false;
export function markOpenedWatchApp() { backFromWatchApp = true; }

export function startWatchSync() {
  if (!healthConnectExists()) return;
  void useWatch.getState().refresh(true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const force = backFromWatchApp;
    backFromWatchApp = false;
    void useWatch.getState().refresh(force);
  });
  // treino novo, editado ou apagado: grava de novo (e procura os batimentos) logo
  let last = useAppStore.getState().data?.workouts;
  useAppStore.subscribe(s => {
    const w = s.data?.workouts;
    if (w === last) return;
    last = w;
    setTimeout(() => void useWatch.getState().refresh(true), 1500);
  });
}
