// Mantém os lembretes do Android (por data, M47) de acordo com o plano ativo, os treinos feitos,
// as notas de dia, os treinos remarcados, o horário e o ajuste. Refaz a cada mudança e quando o app volta para a tela.
import { remindersFor, remindersKey, REMINDER_IDS } from '../../domain/reminders';
import { notificationsAvailable, syncReminders, TRAINING_REMINDERS } from '../../platform/notifications';
import { useErrorLog } from '../../platform/error-log';
import { weekStartSetting, type AppData } from '../../domain/model';
import { useAppStore } from '../../store';

const plan = (d: AppData) => (d.activePlanId ? d.plans[d.activePlanId] : undefined);
const listFor = (d: AppData) => remindersFor(plan(d), { workouts: d.workouts, dayNotes: d.dayNotes ?? {}, moves: d.moves ?? {}, extraDays: d.extraDays ?? {}, weekStart: weekStartSetting(d.settings), now: new Date() });

let last: string | null = null;
/** Faltou a permissão: refaz na volta ao app, porque a pessoa pode ter liberado nas configurações. */
let denied = false;

function send(data: AppData) {
  const enabled = !!data.settings.trainingReminders;
  const reminders = listFor(data);
  last = remindersKey(enabled, reminders);
  syncReminders(TRAINING_REMINDERS, REMINDER_IDS, reminders.map(r => ({ ...r, title: 'Hora do treino' })), enabled)
    .then(r => { denied = r === 'denied'; }, e => { last = null; useErrorLog.getState().report(e, 'Lembretes de treino'); });
}

export function startRemindersSync() {
  if (!notificationsAvailable()) return;
  const sync = (data: AppData | null, resumed = false) => {
    if (data && ((resumed && denied) || remindersKey(!!data.settings.trainingReminders, listFor(data)) !== last)) send(data);
  };
  sync(useAppStore.getState().data);
  useAppStore.subscribe(s => sync(s.data));
  // a lista cobre só os próximos dias e o dia de hoje muda: refaz quando o app volta à tela
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(useAppStore.getState().data, true); });
}

/** Depois de conceder a permissão, força refazer (a assinatura não muda com a permissão). */
export function resyncReminders() {
  const data = useAppStore.getState().data;
  if (data) send(data);
}
