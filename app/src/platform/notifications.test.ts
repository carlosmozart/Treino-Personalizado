// KT10: um dono para cada número de aviso, e um agendador por categoria.
import { afterEach, describe, expect, it, vi } from 'vitest';
import contract from './fixtures/native-bridge.json' with { type: 'json' };
import { DOSE_REMINDER_IDS } from '../domain/protocol-reminders';
import { REMINDER_IDS } from '../domain/reminders';
import { DOSE_REMINDERS, REST_COUNTDOWN_ID, REST_NOTIFICATION_ID, syncReminders, TRAINING_REMINDERS } from './notifications';

afterEach(() => { delete (globalThis as { Capacitor?: unknown }).Capacitor; });

function install(display = 'granted') {
  const calls: string[] = [];
  const log = (name: string) => vi.fn(async (o: { notifications: { id: number }[] }) => { await Promise.resolve(); calls.push(`${name} ${o.notifications.map(n => n.id).join(',')}`); });
  const state = { display };
  const plugin = { checkPermissions: async () => state, requestPermissions: async () => state, createChannel: vi.fn(async () => undefined), cancel: log('cancela'), schedule: log('agenda') };
  (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { LocalNotifications: plugin } };
  return { calls, plugin, state };
}
const reminder = (id: number) => ({ id, at: new Date(Date.now() + 60_000), title: 't', body: 'b' });

describe('avisos do Android', () => {
  it('nenhum número serve a dois avisos, e os do descanso são os do Java', () => {
    const all = [...REMINDER_IDS, REST_COUNTDOWN_ID, REST_NOTIFICATION_ID, ...DOSE_REMINDER_IDS];
    expect(new Set(all).size).toBe(all.length);
    // NativeCorePluginTest confere os mesmos números no RestTimer.java
    expect(contract.restNotificationIds).toEqual({ countdown: REST_COUNTDOWN_ID, alert: REST_NOTIFICATION_ID });
  });

  it('só o de dose esconde o conteúdo na tela bloqueada, e os canais não se misturam', () => {
    expect(DOSE_REMINDERS.channel).toMatchObject({ visibility: 0 });
    expect(TRAINING_REMINDERS.channel).toMatchObject({ visibility: 1 });
    expect(TRAINING_REMINDERS.channel.id).not.toBe(DOSE_REMINDERS.channel.id);
  });

  it('dois pedidos seguidos da mesma categoria não se misturam: vale o último', async () => {
    const { calls } = install();
    await Promise.all([syncReminders(TRAINING_REMINDERS, [1, 2], [reminder(1), reminder(2)], true), syncReminders(TRAINING_REMINDERS, [1, 2], [reminder(1)], true)]);
    expect(calls).toEqual(['cancela 1,2', 'agenda 1,2', 'cancela 1,2', 'agenda 1']);
  });

  it('sem permissão não agenda e avisa quem chamou; uma falha não trava os próximos', async () => {
    const { calls, plugin, state } = install('denied');
    expect(await syncReminders(DOSE_REMINDERS, [1], [reminder(1)], true)).toBe('denied');
    state.display = 'granted';
    plugin.schedule.mockRejectedValueOnce(new Error('caiu'));
    await expect(syncReminders(DOSE_REMINDERS, [1], [reminder(1)], true)).rejects.toThrow('caiu');
    expect(await syncReminders(DOSE_REMINDERS, [1], [reminder(1)], true)).toBe('done');
    expect(calls.at(-1)).toBe('agenda 1');
  });
});
