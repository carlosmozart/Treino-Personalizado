import { useState } from 'react';
import { openNativeScreen, useNativeScreens } from '../../platform/native-screens';
import { useAppStore } from '../../store';
import { currentLook } from '../profile/NativeAbout';

/** Só no APK de teste (KT17): o mesmo histórico na tela nova, só para ver. */
export function NativeHistoryButton() {
  const available = useNativeScreens(s => s.native.includes('historico'));
  const [failed, setFailed] = useState(false);
  if (failed) return <p role="status" className="text-sm text-muted">A tela nova não abriu neste aparelho. O histórico continua aqui.</p>;
  if (!available) return null;
  const open = async () => {
    const settings = useAppStore.getState().data?.settings;
    if (settings) setFailed(!await openNativeScreen('historico', { look: currentLook(settings, new Date()) }));
  };
  return <button type="button" onClick={() => void open()} className="h-11 w-full rounded-xl bg-surface-2 px-4 font-semibold">Abrir o Histórico novo (em teste)</button>;
}
