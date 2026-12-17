// Relógio no Início: o sono da noite, os passos de hoje e os últimos batimentos, lidos do Health
// Connect, com "Sincronizar" à mão. Com o relógio ligado o cartão aparece sempre, mesmo sem dados:
// aí ele diz o que falta (permissão, o app do relógio passar os dados) em vez de sumir.
import { useEffect, useState } from 'react';
import { durationText, READ_KINDS } from '../../domain/watch';
import { formatNumber } from '../../ui/format';
import { openWatchApp, watchAppPackage } from '../../platform/health-connect';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { errorText, markOpenedWatchApp, useWatch } from './watch-store';

const clock = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const APP_NAME: Record<string, string> = {
  'com.mi.health': 'Mi Fitness', 'com.xiaomi.wearable': 'Mi Fitness', 'com.xiaomi.hm.health': 'Zepp Life',
  'com.sec.android.app.shealth': 'Samsung Health', 'com.google.android.apps.fitness': 'Google Fit'
};

export function WatchHomeCard() {
  const on = useAppStore(s => !!s.data?.settings.watch?.read);
  const { night, steps, heart24h, errors, at, busy, granted, status, refresh } = useWatch();
  const setTab = useUiStore(s => s.setTab);
  const [app, setApp] = useState<string | null>(null);
  const [openError, setOpenError] = useState('');
  useEffect(() => { if (on) void watchAppPackage().then(setApp); }, [on]);
  if (!on) return null;

  const missing = READ_KINDS.filter(k => !granted.includes(k));
  const nothing = !night && !steps && !heart24h?.count;
  const appName = app ? (APP_NAME[app] ?? 'o app do relógio') : null;
  const phases = night ? [night.deepMin ? `profundo ${durationText(night.deepMin)}` : '', night.remMin ? `REM ${durationText(night.remMin)}` : ''].filter(Boolean).join(' · ') : '';
  const openApp = async () => {
    setOpenError('');
    markOpenedWatchApp();
    try { await openWatchApp(); } catch (e) { setOpenError(errorText(e)); }
  };

  return (
    <section aria-label="Relógio" className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted">Do relógio{at ? ` · lido às ${clock(at)}` : ''}</p>
        <button type="button" onClick={() => void refresh(true)} disabled={busy} aria-label="Sincronizar com o relógio"
          className="h-9 rounded-lg bg-surface-2 px-3 text-sm font-semibold disabled:opacity-50">
          {busy ? 'Lendo…' : 'Sincronizar'}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <div>
          <p className="text-sm text-muted">Sono</p>
          {night ? (
            <>
              <p className="text-lg font-bold" data-testid="sono-da-noite">{durationText(night.asleepMin)}</p>
              {night.start > 0 && <p className="text-xs text-muted">{clock(night.start)} às {clock(night.end)}{phases ? ` · ${phases}` : ''}</p>}
            </>
          ) : <p className="text-sm text-faint">Sem dados desta noite</p>}
        </div>
        <div>
          <p className="text-sm text-muted">Passos hoje</p>
          <p className="text-lg font-bold" data-testid="passos-de-hoje">{steps === null ? '—' : formatNumber(steps)}</p>
        </div>
      </div>
      <p className="mt-2 text-sm text-muted" data-testid="batimentos-24h">
        {heart24h === null ? 'Batimentos: —'
          : heart24h.last ? `Batimentos: ${heart24h.count} medidas em 24 h · último ${heart24h.last.bpm} bpm às ${clock(heart24h.last.at)}`
            : heart24h.count ? `Batimentos: ${heart24h.count} medidas em 24 h${heart24h.avg !== null ? ` · média ${heart24h.avg} bpm` : ''}`
              : 'Batimentos: nada nas últimas 24 h'}
      </p>
      {status && status !== 'available' && <p role="status" className="mt-2 text-sm font-semibold">O Health Connect não está pronto neste aparelho.</p>}
      {status === 'available' && missing.length > 0 && (
        <p role="status" className="mt-2 text-sm">
          Falta liberar a leitura no Health Connect.{' '}
          <button type="button" onClick={() => setTab('perfil')} className="font-semibold text-primary">Ver em Perfil › Relógio</button>
        </p>
      )}
      {errors.length > 0 && (
        <ul role="alert" aria-label="Erros do relógio" className="mt-2 space-y-1 rounded-xl bg-surface-2 p-2 text-xs">
          {errors.map(e => <li key={e}>{e}</li>)}
        </ul>
      )}
      {nothing && status === 'available' && !missing.length && !busy && (
        <p className="mt-2 text-sm text-muted">
          Nada chegou ainda. Quem passa os dados do relógio para o Health Connect é {appName ? `o ${appName}` : 'o app do relógio'}: abra ele para sincronizar e volte aqui.
        </p>
      )}
      {appName && (
        <button type="button" onClick={() => void openApp()} className="mt-2 h-10 w-full rounded-xl bg-surface-2 text-sm font-semibold">
          Abrir o {appName} para sincronizar o relógio
        </button>
      )}
      {openError && <p role="alert" className="mt-1 text-xs">{openError}</p>}
    </section>
  );
}
