// Z4: mantém os lembretes de dose do Android de acordo com os protocolos, as doses registradas e os
// ajustes. Este módulo só baixa quando os lembretes estão ou estiveram ligados (ver dose-reminders-start).
import { DOSE_REMINDER_IDS, doseRemindersFor, doseRemindersKey, doseRemindersOn } from '../../domain/protocol-reminders';
import { DOSE_REMINDERS, syncReminders } from '../../platform/notifications';
import { useErrorLog } from '../../platform/error-log';
import { useAppStore } from '../../store';

let last: string | null = null;
/** Faltou a permissão: refaz na volta ao app, porque a pessoa pode ter liberado nas configurações. */
let denied = false;

/** Refaz os avisos se algo mudou (`force`: mesmo igual, depois de conceder a permissão; `resumed`: o app voltou à tela). */
export function syncDoseRemindersNow(force = false, resumed = false): void {
  const data = useAppStore.getState().data;
  if (!data) return;
  const on = doseRemindersOn(data);
  const list = doseRemindersFor(data, new Date());
  const k = doseRemindersKey(on, list);
  if (!force && !(resumed && denied) && k === last) return;
  last = k;
  syncReminders(DOSE_REMINDERS, DOSE_REMINDER_IDS, list, on)
    .then(r => { denied = r === 'denied'; }, e => { last = null; useErrorLog.getState().report(e, 'Lembretes'); });
}
