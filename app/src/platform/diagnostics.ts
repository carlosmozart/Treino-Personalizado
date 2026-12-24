// O que o Android sabe do aparelho e do que aconteceu com a página fechada (NativeCore.diagnostics).
// A página guarda o retrato a cada abertura e volta, e o diário recebe só o que mudou.
import type { Marks } from '../domain/test-checklist';
import { isAndroid, isNative } from './platform';
import { logEvent, mark, type AppEvent } from './event-log';

export interface DeviceFacts {
  package?: string; version?: string; installedAt?: number; updatedAt?: number; sdk?: number; model?: string; bootAt?: number;
  fontScale?: number; density?: number; screenReader?: boolean; notifications?: boolean; exactAlarm?: boolean; powerSave?: boolean;
  batteryFree?: boolean; dontKeep?: boolean; alarmVolume?: string; doNotDisturb?: boolean; freeMb?: number;
  channels?: { id: string; importance: number; sound: boolean; vibration: boolean }[];
  exits?: { at: number; reason: string; detail: string }[];
}
export interface Diagnostics { device: DeviceFacts; journal: { events: { at: number; text: string }[]; marks: Marks } }

interface LocalNotifications {
  getPending?(): Promise<{ notifications: { id: number; schedule?: { at?: string | Date } }[] }>;
  getDeliveredNotifications?(): Promise<{ notifications: { id: number }[] }>;
  addListener?(event: string, cb: (e: { id?: number; notification?: { id: number } }) => void): unknown;
}
const plugins = () => (globalThis as { Capacitor?: { Plugins?: { NativeCore?: { diagnostics?(): Promise<Diagnostics> }; LocalNotifications?: LocalNotifications } } }).Capacitor?.Plugins;

export async function readDiagnostics(): Promise<Diagnostics | null> {
  const core = isAndroid() ? plugins()?.NativeCore : undefined;
  return core?.diagnostics ? core.diagnostics() : null;
}

/** O APK de teste (-PappNovo) mostra o roteiro na tela do relatório. */
export const isTestApp = (d: Diagnostics | null) => !!d?.device.package?.endsWith('.novo');

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (ms: number) => { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const yes = (v: boolean | undefined) => (v === undefined ? '?' : v ? 'sim' : 'não');

/** O que muda o resultado de um teste: cada mudança vira uma linha do diário. */
export function conditions(d: DeviceFacts): Record<string, string> {
  return {
    versão: d.version ?? '?',
    'fonte do Android': d.fontScale === undefined ? '?' : `${Math.round(d.fontScale * 100)}%`,
    'leitor de tela': yes(d.screenReader),
    notificações: d.notifications === undefined ? '?' : d.notifications ? 'liberadas' : 'bloqueadas',
    'alarme exato': d.exactAlarm === undefined ? '?' : d.exactAlarm ? 'liberado' : 'bloqueado',
    'economia de bateria': yes(d.powerSave),
    'não perturbe': yes(d.doNotDisturb),
    'não manter atividades': yes(d.dontKeep),
    'volume do alarme': d.alarmVolume ?? '?',
    fuso: Intl.DateTimeFormat().resolvedOptions().timeZone
  };
}

export function deviceReport({ device: d }: Diagnostics): string[] {
  return [
    `${d.model ?? '?'} · Android API ${d.sdk ?? '?'} · ${d.package ?? '?'} ${d.version ?? '?'}`,
    `Instalado em ${d.installedAt ? stamp(d.installedAt) : '?'}, atualizado em ${d.updatedAt ? stamp(d.updatedAt) : '?'}; aparelho ligado desde ${d.bootAt ? stamp(d.bootAt) : '?'}`,
    Object.entries(conditions(d)).filter(([k]) => k !== 'versão').map(([k, v]) => `${k}: ${v}`).join('; '),
    `Livre da economia de bateria: ${yes(d.batteryFree)}; espaço livre: ${d.freeMb ?? '?'} MB; densidade ${d.density ?? '?'}`,
    ...(d.channels ?? []).map(c => `Canal ${c.id}: ${c.importance === 0 ? 'BLOQUEADO' : `importância ${c.importance}`}, som ${yes(c.sound)}, vibração ${yes(c.vibration)}`),
    ...(d.exits ?? []).map(e => `Fechado em ${stamp(e.at)}: ${e.reason}${e.detail ? ` (${e.detail})` : ''}`),
    ...Object.entries(d).filter(([k]) => k.startsWith('falhou_')).map(([k, v]) => `Não deu para ler ${k.slice(7)}: ${String(v)}`)
  ];
}

/** A fonte pedida nas configurações do Android (1 = normal), da última leitura. */
let scale = 1;
export const androidFontScale = () => scale;

const KEY = 'vigor-aparelho';
interface Snapshot { conditions: Record<string, string>; bootAt?: number | undefined; updatedAt?: number | undefined; reminders?: string | undefined }

function last(): Snapshot | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Snapshot | null; return v && typeof v.conditions === 'object' ? v : null; } catch { return null; }
}

const isReminder = (id: number) => id >= 4100 && id <= 4113;

/** Os lembretes de treino marcados no Android. Os de dose ficam de fora: o relatório não fala do Protocolo. */
async function reminders(): Promise<string | undefined> {
  const p = isNative() ? plugins()?.LocalNotifications : undefined;
  if (!p?.getPending) return undefined;
  const pending = (await p.getPending()).notifications.filter(n => isReminder(n.id));
  if ((await p.getDeliveredNotifications?.())?.notifications.some(n => isReminder(n.id))) { logEvent('lembrete de treino na barra do Android'); mark('reminder.seen'); }
  const next = pending.map(n => (n.schedule?.at ? new Date(n.schedule.at).getTime() : NaN)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  return `${pending.length}${next ? `, próximo em ${stamp(next)}` : ''}`;
}

/** Compara com o retrato anterior e anota o que mudou. */
export async function checkDevice(): Promise<void> {
  const d = await readDiagnostics();
  if (!d) return;
  scale = d.device.fontScale ?? 1;
  const before = last(), now = conditions(d.device), planned = await reminders();
  const changed = Object.entries(now).filter(([k, v]) => before?.conditions[k] !== v);
  if (changed.length) logEvent(`aparelho: ${changed.map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (before?.conditions.notificações === 'bloqueadas' && now.notificações === 'liberadas') mark('permission.back');
  if (d.device.screenReader) mark('screen-reader');
  // o relógio do aparelho pode ser acertado: só uma diferença grande é um reinício
  if (before?.bootAt && d.device.bootAt && d.device.bootAt - before.bootAt > 60_000) {
    logEvent('o aparelho foi reiniciado');
    if (planned && !planned.startsWith('0')) mark('reminder.reboot');
  }
  if (before?.updatedAt && d.device.updatedAt && d.device.updatedAt !== before.updatedAt) { logEvent(`instalado por cima: ${before.conditions.versão} → ${now.versão}`); mark('update'); }
  // na primeira leitura não há com o que comparar: valem as datas do próprio Android
  if (!before && d.device.installedAt && d.device.updatedAt && d.device.updatedAt - d.device.installedAt > 60_000) { logEvent(`instalado por cima de uma versão anterior: agora ${now.versão}`); mark('update'); }
  if (planned !== undefined && planned !== before?.reminders) logEvent(`lembretes de treino marcados: ${planned}`);
  localStorage.setItem(KEY, JSON.stringify({ conditions: now, bootAt: d.device.bootAt, updatedAt: d.device.updatedAt, reminders: planned } satisfies Snapshot));
}

/** Um lembrete que chega ou é tocado com o app vivo. */
export function watchReminders(): void {
  const p = isNative() ? plugins()?.LocalNotifications : undefined;
  if (!p?.addListener) return;
  const on = (what: string) => (e: { id?: number; notification?: { id: number } }) => {
    if (isReminder(e.id ?? e.notification?.id ?? 0)) { logEvent(`lembrete de treino ${what}`); mark('reminder.seen'); }
  };
  p.addListener('localNotificationReceived', on('recebido'));
  p.addListener('localNotificationActionPerformed', on('tocado'));
}

/** O diário da página e o do Android numa linha do tempo só. */
export function mergeEvents(page: readonly AppEvent[], native: Diagnostics | null): AppEvent[] {
  const other = (native?.journal.events ?? []).map(e => ({ at: new Date(e.at).toISOString(), text: `[Android] ${e.text}` }));
  return [...page, ...other].sort((a, b) => a.at.localeCompare(b.at));
}
