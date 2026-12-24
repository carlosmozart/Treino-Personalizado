// Relógio pelo Health Connect (Android, plugin nativo HealthConnect). No navegador e no iPhone não
// existe: tudo responde "indisponível".
import { isAndroid } from './platform';
import type { HcKind, HcWorkout, SleepSession } from '../domain/watch';

export type HcStatus = 'available' | 'not-installed' | 'update-required' | 'unsupported';

interface HealthConnectPlugin {
  status(): Promise<{ status: HcStatus; granted: HcKind[] }>;
  request(o: { kinds: HcKind[] }): Promise<{ granted: HcKind[] }>;
  openSettings(): Promise<void>;
  heartRate(o: { start: string; end: string }): Promise<{ samples: [number, number][]; origins?: string[] }>;
  sleep(o: { start: string; end: string }): Promise<{ sessions: SleepSession[] }>;
  steps(o: { start: string; end: string }): Promise<{ days: { date: string; count: number }[] }>;
  exercises(o: { start: string; end: string }): Promise<{ sessions: HcExercise[] }>;
  writeWorkout(o: HcWorkout & { version: number }): Promise<void>;
  deleteWorkouts(o: { ids: string[] }): Promise<void>;
  heartTotals(o: { start: string; end: string }): Promise<{ totals: HeartTotals }>;
  sleepTotals(o: { start: string; end: string }): Promise<{ totals: { minutes: number; origins: string[] } }>;
  probe(o: { start: string; end: string }): Promise<{ result: Record<string, unknown> }>;
  watchApp(): Promise<{ package: string | null }>;
  openWatchApp(): Promise<{ package: string }>;
}

export interface HeartTotals { count: number; avg: number | null; max: number | null; min: number | null; origins: string[] }

export interface HcExercise { start: number; end: number; type: number; title: string | null; origin: string; clientId: string | null }

function plugin(): HealthConnectPlugin | undefined {
  if (!isAndroid()) return undefined;
  return (globalThis as { Capacitor?: { Plugins?: { HealthConnect?: HealthConnectPlugin } } }).Capacitor?.Plugins?.HealthConnect;
}

/** O plugin existe neste app (APK novo o bastante)? */
export const healthConnectExists = () => !!plugin();

export async function hcStatus(): Promise<{ status: HcStatus; granted: HcKind[] }> {
  const p = plugin();
  if (!p) return { status: 'unsupported', granted: [] };
  return p.status();
}

export async function hcRequest(kinds: HcKind[]): Promise<HcKind[]> {
  return (await plugin()!.request({ kinds })).granted;
}

export async function hcOpenSettings(): Promise<void> {
  await plugin()?.openSettings();
}

const iso = (ms: number) => new Date(ms).toISOString();

/** Batimentos um a um, em ordem, e de quais apps vieram. */
export async function hcHeartRate(start: number, end: number) {
  const { samples, origins = [] } = await plugin()!.heartRate({ start: iso(start), end: iso(end) });
  return { samples, origins };
}

export async function hcSleep(start: number, end: number) {
  return (await plugin()!.sleep({ start: iso(start), end: iso(end) })).sessions;
}

/** Passos por dia, de `from` até `to` (datas locais, `to` incluído). */
export async function hcSteps(from: string, toExclusive: string) {
  return (await plugin()!.steps({ start: from, end: toExclusive })).days;
}

export async function hcExercises(start: number, end: number) {
  return (await plugin()!.exercises({ start: iso(start), end: iso(end) })).sessions;
}

export async function hcWriteWorkout(w: HcWorkout, version: number) {
  await plugin()!.writeWorkout({ ...w, version });
}

/** Batimentos pelo total do Health Connect (média, máxima, mínima, medidas). */
export async function hcHeartTotals(start: number, end: number) {
  return (await plugin()!.heartTotals({ start: iso(start), end: iso(end) })).totals;
}

/** Minutos de sono pelo total do Health Connect. */
export async function hcSleepTotals(start: number, end: number) {
  return (await plugin()!.sleepTotals({ start: iso(start), end: iso(end) })).totals;
}

/** Diagnóstico: leitura um a um x total, por tipo. */
export async function hcProbe(start: number, end: number) {
  return (await plugin()!.probe({ start: iso(start), end: iso(end) })).result;
}

/** O app do relógio instalado (pacote), ou null. */
export async function watchAppPackage(): Promise<string | null> {
  const p = plugin();
  if (!p?.watchApp) return null;
  try { return (await p.watchApp()).package; } catch { return null; }
}

export async function openWatchApp(): Promise<void> {
  await plugin()!.openWatchApp();
}

export async function hcDeleteWorkouts(ids: string[]) {
  if (ids.length) await plugin()!.deleteWorkouts({ ids });
}
