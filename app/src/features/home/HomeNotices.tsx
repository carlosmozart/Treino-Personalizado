import { backupReminderDue, updateMeta } from '../../domain/actions';
import { canAutoBackup } from '../../platform/backup-file';
import { useAutoBackupStatus } from '../../platform/auto-backup-status';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { useState } from 'react';
import { addDays, toDateKey } from '../../domain/dates';
import { daysBetween, photoReminderDue } from '../../domain/photos';
import { lastPhotoDate } from '../../storage/photos';
import { goToHelp } from '../help/help-nav';

const SNOOZE_KEY = 'tp-foto-adiada';
const readSnooze = () => { try { return localStorage.getItem(SNOOZE_KEY); } catch { return null; } };

/**
 * Avisos no topo do Início: boas-vindas para quem instala do zero (o cadastro do app antigo
 * era obrigatório; aqui é um convite, sem travar o app) e lembrete de backup.
 */
export function HomeNotices() {
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  const setTab = useUiStore(s => s.setTab);
  // KT03: só a cópia em Downloads, e que não esteja falhando, dispensa o lembrete: a de dentro do app some com ele
  const place = useAutoBackupStatus(s => s.place);
  const failing = useAutoBackupStatus(s => !!s.error);
  const goToBackup = () => void goToHelp({ tab: 'perfil', anchor: 'backup' });
  const [snoozed, setSnoozed] = useState(false);
  if (!data) return null;
  // KT09: o app não pede dados antes de a pessoa ter um plano ou um treino; dá para começar sem eles
  const started = !!data.activePlanId || data.workouts.length > 0;
  const welcome = started && !data.profile.name.trim() && !data.meta.hintsSeen.welcome;
  const autoOn = canAutoBackup() && (data.settings.autoBackup ?? true);
  const inApp = autoOn && place === 'app' && data.workouts.length > 0 && !data.meta.hintsSeen.copyInApp;
  const backup = !inApp && backupReminderDue(data, new Date(), autoOn && place !== 'app' && !failing);
  const dismiss = (hint: string) => run(d => updateMeta(d, { hintsSeen: { [hint]: true } }));
  // Y20: hora da foto de progresso (a data da última fica neste aparelho, como as fotos)
  const today = toDateKey(new Date());
  const lastPhoto = lastPhotoDate();
  const photoDue = !snoozed && photoReminderDue(data.settings.photoReminderWeeks, lastPhoto, today, readSnooze());
  const snoozePhoto = () => {
    try { localStorage.setItem(SNOOZE_KEY, addDays(today, 7)); } catch { /* sem armazenamento: some só até recarregar */ }
    setSnoozed(true);
  };

  return (
    <>
      {welcome && (
        <section className="rounded-2xl border border-primary bg-surface p-4">
          <h2 className="text-lg font-bold">Complete seus dados, se quiser</h2>
          <p className="mt-1 text-muted">Com altura, peso e nível de atividade, o app calcula a meta de água e o gasto calórico. O treino funciona sem eles.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => dismiss('welcome')} className="h-12 rounded-xl bg-surface-2 font-bold">Agora não</button>
            <button type="button" onClick={() => { dismiss('welcome'); setTab('perfil'); }} className="h-12 rounded-xl bg-primary font-bold text-white">Preencher</button>
          </div>
        </section>
      )}
      {photoDue && lastPhoto && (
        <section aria-label="Hora da foto de progresso" className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-bold">Hora da foto de progresso</h2>
          <p className="mt-1 text-sm text-muted">A última foi há {Math.round(daysBetween(lastPhoto, today) / 7)} semanas. Mesma luz e mesma pose deixam a comparação justa.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={snoozePhoto} className="h-11 rounded-xl bg-surface-2 text-sm font-bold">Daqui a uma semana</button>
            <button type="button" onClick={() => { useUiStore.setState({ openPhotos: true }); void goToHelp({ tab: 'progresso', view: 'goals', anchor: 'fotos' }); }}
              className="h-11 rounded-xl bg-primary text-sm font-bold text-white">Tirar agora</button>
          </div>
        </section>
      )}
      {inApp && (
        <section aria-label="Cópia automática no app" className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-bold">A cópia automática fica no app</h2>
          <p className="mt-1 text-sm text-muted">
            Sem senha, ela não vai mais para Downloads, onde quem abrisse a pasta lia seus dados. No app ninguém mais lê, mas a cópia some se ele for desinstalado. Com uma senha, ela volta a ir para Downloads. Cópias antigas podem continuar lá, em TreinoPersonalizado: apague as que não quiser.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => dismiss('copyInApp')} className="h-11 rounded-xl bg-surface-2 text-sm font-bold">Entendi</button>
            <button type="button" onClick={() => { dismiss('copyInApp'); goToBackup(); }} className="h-11 rounded-xl bg-primary text-sm font-bold text-white">Pôr uma senha</button>
          </div>
        </section>
      )}
      {backup && (
        <section className="rounded-2xl border border-warning/50 bg-surface p-4">
          <h2 className="font-bold">Faça um backup</h2>
          <p className="mt-1 text-sm text-muted">
            {data.meta.lastBackupAt ? 'Seu último backup tem mais de 2 semanas.' : 'Você ainda não fez nenhum backup.'} Se o celular for trocado ou o app apagado, os treinos se perdem.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => dismiss('backupReminderOff')} className="h-11 rounded-xl bg-surface-2 text-sm font-bold">Não lembrar</button>
            <button type="button" onClick={() => setTab('perfil')} className="h-11 rounded-xl bg-primary text-sm font-bold text-white">Fazer backup</button>
          </div>
        </section>
      )}
    </>
  );
}
