import { useState } from 'react';
import { CREDITS } from '../../data/credits';
import { RELEASE_NOTES } from '../../data/release-notes';
import { toDateKey } from '../../domain/dates';
import type { Settings } from '../../domain/model';
import { seasonColors } from '../../domain/seasonal';
import { textPercent } from '../../domain/text-scale';
import { errorReport, useErrorLog } from '../../platform/error-log';
import { openNativeScreen, useNativeScreens, type Look } from '../../platform/native-screens';
import { problemReportUrl } from '../../platform/problem-report';
import { useAppStore } from '../../store';
import { ACCENTS, SEASON_ACCENT } from '../../ui/theme';

/** A aparência de agora, com as cores da época. */
export function currentLook(settings: Settings, now: Date): Look {
  const season = seasonColors(settings, toDateKey(now));
  return {
    theme: settings.theme ?? 'system', season: season ?? null, textPercent: textPercent(settings),
    accent: season ? SEASON_ACCENT[season] : (ACCENTS.find(a => a.id === settings.accent) ?? ACCENTS[0]!).hex
  };
}

/** Tudo o que a tela Sobre em Kotlin mostra (AboutInput, no Kotlin): os textos têm uma fonte só. */
export function aboutInput(settings: Settings, now: Date) {
  const { entries } = useErrorLog.getState();
  return {
    look: currentLook(settings, now), version: __APP_VERSION__, notes: RELEASE_NOTES.slice(0, 4).map(({ version, items }) => ({ version, items })), credits: CREDITS,
    problemUrl: problemReportUrl(__APP_VERSION__, navigator.userAgent, entries),
    // os últimos bastam para um relato, e o Android limita o tamanho do que passa entre telas
    errors: entries.length ? errorReport(entries.slice(-10), __APP_VERSION__, navigator.userAgent).slice(0, 40_000) : null
  };
}

/** Só no APK de teste (KT16): a mesma parte do app, na tela nova. Os botões da página continuam abaixo. */
export function NativeAboutButton() {
  const available = useNativeScreens(s => s.native.includes('sobre'));
  const [failed, setFailed] = useState(false);
  if (failed) return <p role="status" className="text-sm text-muted">A tela nova não abriu neste aparelho. Use os botões abaixo.</p>;
  if (!available) return null;
  const open = async () => {
    const settings = useAppStore.getState().data?.settings;
    if (settings) setFailed(!await openNativeScreen('sobre', aboutInput(settings, new Date())));
  };
  return <button type="button" onClick={() => void open()} className="h-11 rounded-xl bg-surface-2 px-4 font-semibold">Abrir a tela Sobre nova (em teste)</button>;
}
