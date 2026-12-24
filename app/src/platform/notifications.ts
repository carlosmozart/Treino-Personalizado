// Notificações locais do Android (plugin LocalNotifications do Capacitor, já no APK).
// Lembretes semanais e aviso do descanso.
// O aviso do descanso é agendado no sistema assim que o descanso começa: toca pelo canal de
// alarme criado no MainActivity (volume de "Alarmes", não o de mídia) com o app aberto, em
// segundo plano ou com a tela bloqueada. No navegador nada disso existe e fica o bipe da página.
import { isNative } from './platform';
import { restTimerPlugin } from './rest-timer';

interface Permission { display: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' }

interface LocalNotificationsPlugin {
  checkPermissions(): Promise<Permission>;
  requestPermissions(): Promise<Permission>;
  checkExactNotificationSetting?(): Promise<{ exact_alarm: string }>;
  changeExactNotificationSetting?(): Promise<{ exact_alarm: string }>;
  schedule(o: { notifications: unknown[] }): Promise<unknown>;
  createChannel?(o: Record<string, unknown>): Promise<void>;
  cancel(o: { notifications: { id: number }[] }): Promise<void>;
}

function plugin(): LocalNotificationsPlugin | null {
  if (!isNative()) return null;
  return (globalThis as { Capacitor?: { Plugins?: { LocalNotifications?: LocalNotificationsPlugin } } }).Capacitor?.Plugins?.LocalNotifications ?? null;
}

/** A contagem do descanso, mostrada pelo próprio Android (COUNTDOWN_ID, no RestTimer.java). */
export const REST_COUNTDOWN_ID = 4198;
export const REST_NOTIFICATION_ID = 4199;
/** Mesmo canal do app atual, criado no MainActivity (som e vibração ficam no canal). */
const REST_CHANNEL = 'treino-descanso-v3';

export function restChannelId(sound: boolean, vibrate: boolean): string {
  if (sound && vibrate) return REST_CHANNEL;
  return `${REST_CHANNEL}-${sound ? 'sound' : vibrate ? 'vibrate' : 'silent'}`;
}

export const notificationsAvailable = () => plugin() !== null;

/** Permissão de notificação; pede só se ainda não foi negada. */
export async function ensureNotificationPermission(ask: boolean): Promise<boolean> {
  const p = plugin();
  if (!p) return false;
  let perm = await p.checkPermissions();
  if (perm.display !== 'granted' && ask && perm.display !== 'denied') perm = await p.requestPermissions();
  return perm.display === 'granted';
}

/** Alarme exato (Android 12+ fica nas configurações do sistema). */
export async function exactAlarmAllowed(openSettings: boolean): Promise<boolean> {
  const p = plugin();
  if (!p?.checkExactNotificationSetting) return true;
  let s = await p.checkExactNotificationSetting();
  if (s.exact_alarm !== 'granted' && openSettings && p.changeExactNotificationSetting) s = await p.changeExactNotificationSetting();
  return s.exact_alarm === 'granted';
}

export interface RestAlarmOptions {
  sound: boolean;
  vibrate: boolean;
  /** W15: o aviso diz a próxima série. */
  body: string;
  /** Duração do descanso em segundos (para o aviso da contagem). */
  total: number;
  /** M21: contagem na barra de notificações, com −15s, +15s e Pular (só no APK com o plugin). */
  countdown: boolean;
  /** Aviso de fim do descanso (som ou vibração ligados). */
  alert: boolean;
  /** O treino deste descanso. */
  session: string;
}

/**
 * Agenda (ou reagenda) o fim do descanso. 'exact' toca na hora; 'inexact' (sem a permissão de
 * alarme exato do Android 12+) pode atrasar; null não agendou o aviso de fim.
 */
export async function scheduleRestAlarm(at: Date, o: RestAlarmOptions): Promise<'exact' | 'inexact' | null> {
  const p = plugin();
  if (!p || at.getTime() <= Date.now()) return null;
  if (!(await ensureNotificationPermission(false))) return null;
  const native = restTimerPlugin();
  if (native) {
    // M21: o próprio app mostra a contagem e agenda o fim, para os botões do aviso poderem mudar o horário
    const r = await native.show({
      endsAt: at.getTime(), total: Math.max(1, Math.round(o.total)), countdown: o.countdown, alert: o.alert,
      title: 'Descanso', body: o.body.startsWith('Próxima') ? o.body : '',
      alertTitle: 'Descanso concluído', alertBody: o.body, alertChannel: restChannelId(o.sound, o.vibrate),
      sound: o.sound, vibrate: o.vibrate, session: o.session
    });
    return o.alert ? (r.exact ? 'exact' : 'inexact') : null;
  }
  if (!o.alert) return null;
  await p.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] }).catch(() => undefined);
  await p.schedule({
    notifications: [{
      id: REST_NOTIFICATION_ID,
      title: 'Descanso concluído',
      body: o.body,
      channelId: restChannelId(o.sound, o.vibrate),
      extra: { type: 'rest-finished' },
      schedule: { at, allowWhileIdle: true },
      isExactNotification: true
    }]
  });
  return (await exactAlarmAllowed(false)) ? 'exact' : 'inexact';
}

export async function cancelRestAlarm(): Promise<void> {
  const native = restTimerPlugin();
  if (native) { await native.hide().catch(() => undefined); return; }
  const p = plugin();
  if (!p) return;
  await p.cancel({ notifications: [{ id: REST_NOTIFICATION_ID }] }).catch(() => undefined);
}

// ---------- lembretes com data (treino e dose) ----------

export interface ReminderNotification { id: number; at: Date; title: string; body: string }

interface ReminderCategory { type: string; channel: { id: string } & Record<string, unknown> }

/** Lembretes de treino (M47). O canal é versionado porque o Android congela o que já foi criado. */
export const TRAINING_REMINDERS: ReminderCategory = {
  type: 'training-reminder',
  channel: { id: 'treino-avisos-v2', name: 'Avisos de treino', description: 'Horários de treino e fim dos descansos', importance: 5, visibility: 1 }
};

/**
 * Lembretes de dose (Z4), em canal próprio com o conteúdo escondido na tela bloqueada (visibility 0 =
 * privado): é coisa de saúde e não deve aparecer para quem pega o celular.
 */
export const DOSE_REMINDERS: ReminderCategory = {
  type: 'dose-reminder',
  channel: { id: 'protocolo-doses-v1', name: 'Lembretes de dose', description: 'Hora das doses do Protocolo', importance: 4, visibility: 0 }
};

/** Um pedido de cada vez por categoria: dois ao mesmo tempo misturariam o que um cancela com o que o outro agenda. */
const queues = new Map<string, Promise<unknown>>();

/**
 * Refaz os lembretes de uma categoria: cancela todos os ids dela e agenda os de agora. Desligado, só
 * cancela. 'denied': falta a permissão, e quem chama tenta de novo quando o app voltar à tela.
 */
export function syncReminders(category: ReminderCategory, ids: number[], reminders: ReminderNotification[], enabled: boolean): Promise<'done' | 'denied'> {
  const { type, channel } = category;
  const work = async (): Promise<'done' | 'denied'> => {
    const p = plugin();
    if (!p) return 'done';
    await p.cancel({ notifications: ids.map(id => ({ id })) }).catch(() => undefined);
    if (!enabled || !reminders.length) return 'done';
    if (!(await ensureNotificationPermission(false))) return 'denied';
    await p.createChannel?.({ ...channel, sound: 'default', vibration: true, lights: true });
    await p.schedule({
      notifications: reminders.map(r => ({
        id: r.id, title: r.title, body: r.body, channelId: channel.id,
        extra: { type },
        schedule: { at: r.at, allowWhileIdle: true },
        isExactNotification: false
      }))
    });
    return 'done';
  };
  const next = (queues.get(type) ?? Promise.resolve()).then(work, work);
  queues.set(type, next);
  return next;
}
