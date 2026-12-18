// Relógio no Início: o sono da noite, os passos de hoje e os últimos batimentos, lidos do Health
// Connect, com "Sincronizar" à mão. Com o relógio ligado o cartão aparece sempre, mesmo sem dados:
// aí ele diz o que falta (permissão, o app do relógio passar os dados) em vez de sumir.
import { useEffect, useMemo, useState } from 'react';
import { addActivity, activityLabel } from '../../domain/activities';
import { addDays, toDateKey } from '../../domain/dates';
import { durationText, READ_KINDS, watchActivities, type WatchActivity } from '../../domain/watch';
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

const DISMISSED_KEY = 'treino-hc-atividades-dispensadas';
function readDismissed(): string[] {
  try { const v = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}
function dayText(ms: number): string {
  const d = toDateKey(new Date(ms)), today = toDateKey(new Date());
  if (d === today) return 'hoje';
  if (d === addDays(today, -1)) return 'ontem';
  return new Date(ms).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

/** Y51: as atividades que o relógio gravou e ainda não estão no app, para registrar com um toque. */
function WatchActivities() {
  const exercises = useWatch(s => s.exercises);
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const list = useMemo(() => data ? watchActivities(exercises, data, new Set(dismissed), new Date()) : [], [exercises, data, dismissed]);
  if (!list.length) return null;
  const add = (a: WatchActivity) => run((d, now) => addActivity(d, { id: a.id, date: a.date, kind: a.kind, minutes: a.minutes, ...(a.note ? { note: a.note } : {}) }, now, toDateKey(now)));
  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-200);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    setDismissed(next);
  };
  return (
    <div className="mt-3 border-t border-line pt-3" data-testid="atividades-do-relogio">
      <p className="text-sm font-semibold">O relógio gravou</p>
      <ul className="mt-1 space-y-2">
        {list.slice(0, 3).map(a => (
          <li key={a.id} className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">{activityLabel(a)}</span>
              <span className="text-muted"> · {durationText(a.minutes)} · {dayText(a.start)} {clock(a.start)}</span>
            </p>
            <button type="button" onClick={() => dismiss(a.id)} aria-label={`Não registrar ${activityLabel(a)}`}
              className="h-9 shrink-0 rounded-lg px-2 text-sm text-muted">Agora não</button>
            <button type="button" onClick={() => add(a)} aria-label={`Registrar ${activityLabel(a)} de ${durationText(a.minutes)}`}
              className="h-9 shrink-0 rounded-lg bg-primary px-3 text-sm font-semibold text-white">Registrar</button>
          </li>
        ))}
      </ul>
      {list.length > 3 && <p className="mt-1 text-xs text-muted">E mais {list.length - 3}.</p>}
      <p className="mt-1 text-xs text-faint">Entra como atividade: aparece na semana e no histórico, sem contar como treino.</p>
    </div>
  );
}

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
          : heart24h.last ? `Batimentos: ${formatNumber(heart24h.count)} medidas em 24 h · último ${heart24h.last.bpm} bpm às ${clock(heart24h.last.at)}`
            : heart24h.count ? `Batimentos: ${formatNumber(heart24h.count)} medidas em 24 h${heart24h.avg !== null ? ` · média ${heart24h.avg} bpm` : ''}`
              : 'Batimentos: nada nas últimas 24 h'}
      </p>
      <WatchActivities />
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
