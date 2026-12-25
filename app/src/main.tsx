import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { App } from './App';
import { isNative } from './platform/platform';
import { flushOnHide, repo, useAppStore } from './store';
import { listenBack, useUiStore } from './store/ui-store';
import { startNativeScreens } from './platform/native-screens';
import { installGlobalErrorHandlers, useErrorLog } from './platform/error-log';
import { logEvent, startEventLog } from './platform/event-log';
import { startTrace } from './features/diagnostics/trace';
import { startAutoBackup } from './platform/auto-backup';
import { loadSystemBackup } from './platform/system-backup';
import { keepFocusedFieldVisible } from './platform/keyboard';
import { useUpdate } from './platform/app-update';
import { startRemindersSync } from './features/plan/reminders-sync';
import { startWatchSync } from './features/watch/watch-store';
import { startDoseRemindersSync } from './features/protocol/dose-reminders-start';
import { startRestNativeSync } from './features/workout/rest-native-sync';
import { startDayWatcher, useToday } from './hooks/use-today';
import { dailyCheck } from './domain/actions';
import { autoSaveBackupFile, canAutoBackup } from './platform/backup-file';
import { autoBackupFailed, autoBackupSaved, updateCopyPlace } from './platform/auto-backup-status';
import { applyAccent, applySeason, applyTheme, SEASON_ACCENT, watchSystemTheme } from './ui/theme';
import { seasonColors } from './domain/seasonal';
import { textPercent } from './domain/text-scale';
import './index.css';

installGlobalErrorHandlers();
logEvent(`app aberto (${__APP_VERSION__})`);
startEventLog(useAppStore);
startTrace();
watchSystemTheme();
// aplica o tema salvo sempre que a escolha muda (inclusive ao carregar e ao restaurar um backup)
useAppStore.subscribe((s, p) => {
  const t = s.data?.settings.theme;
  if (!p.data || t !== p.data.settings.theme) applyTheme(t);
});
// cor de destaque e tema de época: mudam com a escolha e com a virada do dia (o Halloween some em 1º/11)
let lastLook = '';
const applyLook = () => {
  const settings = useAppStore.getState().data?.settings;
  if (!settings) return;
  const season = seasonColors(settings, useToday.getState().today);
  // W18: menos movimento
  if (settings.reduceMotion) document.documentElement.dataset.motion = 'reduce';
  else delete document.documentElement.dataset.motion;
  // W17: tamanho do texto (o app mede quase tudo em rem)
  const size = `${(16 * textPercent(settings)) / 100}px`;
  if (document.documentElement.style.fontSize !== size) document.documentElement.style.fontSize = size;
  const look = `${settings.accent ?? ''}|${season ?? ''}`;
  if (look === lastLook) return;
  lastLook = look;
  applySeason(season);
  applyAccent(settings.accent, season ? SEASON_ACCENT[season] : undefined);
};
useAppStore.subscribe((s, p) => { if (s.data?.settings !== p.data?.settings) applyLook(); });
useToday.subscribe(applyLook);
void useAppStore.getState().init().then(() => {
  // a busca de atualização vem primeiro e cada início fica isolado: um erro num deles (como o da
  // 3.36.0) não pode impedir os outros, muito menos a atualização que traz a correção
  void useUpdate.getState().check(false);
  // o Android mantém o app na memória: voltar a ele não reinicia, então consulta também aqui
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void useUpdate.getState().check(false); });
  const starts: [string, () => void][] = [
    ['Lembretes de treino', startRemindersSync],
    ['Lembretes', startDoseRemindersSync],
    ['Descanso na notificação', startRestNativeSync],
    ['Relógio', startWatchSync],
    ['Telas em Kotlin', () => {
      const { flush, adopt } = useAppStore.getState();
      startNativeScreens({ flush, adopt, show: () => useUiStore.getState().setTab('perfil') }).catch(e => useErrorLog.getState().report(e, 'Telas em Kotlin'));
    }],
    ['Virada do dia', () => startDayWatcher(() => useAppStore.getState().run(dailyCheck))]
  ];
  for (const [where, start] of starts) {
    try { start(); } catch (e) { useErrorLog.getState().report(e, where); }
  }
});
flushOnHide();
listenBack();
if (isNative()) keepFocusedFieldVisible();
if (canAutoBackup()) {
  void loadSystemBackup();
  repo.loadAutoBackupKey().then(key => updateCopyPlace(!!key)).catch(e => useErrorLog.getState().report(e, 'Backup automático'));
  startAutoBackup({
    subscribe: listener => useAppStore.subscribe((s, p) => { if (s.data !== p.data) listener(s.data, p.data); }),
    save: autoSaveBackupFile,
    loadKey: () => repo.loadAutoBackupKey(),
    onError: e => { autoBackupFailed(e); useErrorLog.getState().report(e, 'Backup automático'); },
    onSaved: autoBackupSaved,
    appVersion: __APP_VERSION__
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

// Cache offline só no navegador/PWA: no APK os arquivos já vêm dentro do pacote.
if (!isNative() && 'serviceWorker' in navigator) {
  void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
}
