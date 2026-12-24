// Relógio no Início: o sono da noite, os passos e os últimos batimentos lado a lado, o que o relógio
// gravou hoje (a musculação e as atividades, para registrar com um toque) e um aviso quando o relógio
// para de passar os dados. Com o relógio ligado o cartão aparece sempre, mesmo sem dados: aí ele diz
// o que falta (permissão, o app do relógio passar os dados) em vez de sumir.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { addActivity, activityLabel } from '../../domain/activities';
import { addDays, toDateKey } from '../../domain/dates';
import {
  durationText, isOwnSession, MIN_WATCH_ACTIVITY_MIN, READ_KINDS, sessionActivity, STRENGTH_TYPES, watchActivities, watchActivityId,
  type WatchActivity
} from '../../domain/watch';
import { formatNumber } from '../../ui/format';
import { openWatchApp, watchAppPackage, type HcExercise } from '../../platform/health-connect';
import { useAppStore } from '../../store';
import { useUiStore } from '../../store/ui-store';
import { errorText, markOpenedWatchApp, useWatch } from './watch-store';

const clock = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** Sem quebrar "2 h 01" no meio. */
const nb = (s: string) => s.replace(/ /g, '\u00a0');
/** "6 h 45" (o quadro é estreito). */
const hours = (min: number) => min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
/** Sem medida nova do relógio há mais que isso: ele parou de sincronizar com o celular. */
const STALE_MS = 3 * 3600_000;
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
/** "às 13:43" hoje; "ontem, 13:43" ou "ter., 15/12, 13:43" antes. */
const whenText = (ms: number) => dayText(ms) === 'hoje' ? `às ${clock(ms)}` : `${dayText(ms)}, ${clock(ms)}`;

function Stat({ label, value, sub, testId }: { label: string; value: string; sub?: string | undefined; testId: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-2 px-2.5 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-lg font-bold leading-tight" data-testid={testId}>{nb(value)}</p>
      {sub && <p className="truncate text-xs text-muted">{sub}</p>}
    </div>
  );
}

/**
 * Y51: o que o relógio gravou hoje (a musculação, que dá os batimentos do treino, e as atividades,
 * para registrar) e as atividades dos últimos dias ainda por registrar.
 */
function WatchSessions() {
  const exercises = useWatch(s => s.exercises);
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const pending = useMemo(() => data ? watchActivities(exercises, data, new Set(dismissed), new Date()) : [], [exercises, data, dismissed]);
  if (!data) return null;
  const today = toDateKey(new Date());
  const todays = exercises
    .filter(s => !isOwnSession(s) && toDateKey(new Date(s.start)) === today && (s.end - s.start) / 60_000 >= MIN_WATCH_ACTIVITY_MIN)
    .sort((a, b) => a.start - b.start);
  const older = pending.filter(a => a.date !== today);
  if (!todays.length && !older.length) return null;

  const add = (a: WatchActivity) => run((d, now) => addActivity(d, { id: a.id, date: a.date, kind: a.kind, minutes: a.minutes, ...(a.note ? { note: a.note } : {}) }, now, toDateKey(now)));
  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-200);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    setDismissed(next);
  };
  const buttons = (a: WatchActivity) => (
    <span className="flex shrink-0 gap-1">
      <button type="button" onClick={() => dismiss(a.id)} aria-label={`Não registrar ${activityLabel(a)}`}
        className="h-11 rounded-lg px-2 text-sm text-muted">Agora não</button>
      <button type="button" onClick={() => add(a)} aria-label={`Registrar ${activityLabel(a)} de ${durationText(a.minutes)}`}
        className="h-11 rounded-lg bg-primary px-3 text-sm font-semibold text-white">Registrar</button>
    </span>
  );
  const row = (key: string, name: string, detail: string, right: ReactNode) => (
    <li key={key} className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
      <p className="min-w-0 flex-1 text-sm"><span className="font-semibold">{name}</span><span className="text-muted"> · {detail}</span></p>
      {right}
    </li>
  );
  const todayRow = (s: HcExercise) => {
    const min = Math.round((s.end - s.start) / 60_000);
    const detail = `${nb(durationText(min))} · ${clock(s.start)}`;
    if (STRENGTH_TYPES.includes(s.type)) {
      // a musculação do relógio dá os batimentos do treino do app (ver heartTargets)
      const linked = data.workouts.some(w => w.date === today && w.heart?.watchMin !== undefined && Math.abs(w.heart.watchMin - min) <= 1);
      return row(String(s.start), 'Musculação', detail, <span className="text-xs text-muted">{linked ? 'nos batimentos do treino' : 'sem treino no app'}</span>);
    }
    const id = watchActivityId(s);
    const a = pending.find(p => p.id === id);
    const name = activityLabel(a ?? sessionActivity(s));
    if (a) return row(id, name, detail, buttons(a));
    return row(id, name, detail, data.activities?.[id] ? <span className="text-xs font-semibold text-primary">✓ registrada</span> : null);
  };

  return (
    <div className="mt-3 border-t border-line pt-3" data-testid="atividades-do-relogio">
      {todays.length > 0 && (
        <>
          <p className="text-sm font-semibold">Hoje no relógio</p>
          <ul aria-label="Hoje no relógio" className="mt-1 space-y-2">{todays.map(todayRow)}</ul>
        </>
      )}
      {older.length > 0 && (
        <>
          <p className={`text-sm font-semibold ${todays.length ? 'mt-3' : ''}`}>Para registrar</p>
          <ul aria-label="Atividades do relógio para registrar" className="mt-1 space-y-2">
            {older.slice(0, 3).map(a => row(a.id, activityLabel(a), `${nb(durationText(a.minutes))} · ${nb(`${dayText(a.start)} ${clock(a.start)}`)}`, buttons(a)))}
          </ul>
          {older.length > 3 && <p className="mt-1 text-xs text-muted">E mais {older.length - 3}.</p>}
        </>
      )}
      {pending.length > 0 && <p className="mt-2 text-xs text-faint">Registrada, a atividade aparece na semana e no histórico, sem contar como treino.</p>}
    </div>
  );
}

export function WatchHomeCard() {
  const on = useAppStore(s => !!s.data?.settings.watch?.read);
  const { night, steps, stepsAvg, heart24h, errors, at, busy, granted, status, refresh } = useWatch();
  const setTab = useUiStore(s => s.setTab);
  const [app, setApp] = useState<string | null>(null);
  const [openError, setOpenError] = useState('');
  useEffect(() => { if (on) void watchAppPackage().then(setApp); }, [on]);
  if (!on) return null;

  const missing = READ_KINDS.filter(k => !granted.includes(k));
  const nothing = !night && !steps && !heart24h?.count;
  const appName = app ? (APP_NAME[app] ?? 'o app do relógio') : null;
  const phases = night ? [night.deepMin ? `profundo ${durationText(night.deepMin)}` : '', night.remMin ? `REM ${durationText(night.remMin)}` : '', night.lightMin ? `leve ${durationText(night.lightMin)}` : ''].filter(Boolean).map(nb).join(' · ') : '';
  const lastAt = heart24h?.last?.at ?? null;
  const stale = !busy && lastAt !== null && Date.now() - lastAt > STALE_MS;
  const ready = status === 'available' && !missing.length;
  const openApp = async () => {
    setOpenError('');
    markOpenedWatchApp();
    try { await openWatchApp(); } catch (e) { setOpenError(errorText(e)); }
  };
  const heart = heart24h === null ? { value: '—', sub: '' }
    : heart24h.last ? { value: `${heart24h.last.bpm} bpm`, sub: whenText(heart24h.last.at) }
      : heart24h.count && heart24h.avg !== null ? { value: `${heart24h.avg} bpm`, sub: 'média em 24 h' }
        : { value: '—', sub: 'nada em 24 h' };

  return (
    <section aria-label="Relógio" className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">Do relógio</p>
          <p className="text-xs text-muted" data-testid="relogio-quando">
            {lastAt ? `último dado ${whenText(lastAt)}` : at ? `lido às ${clock(at)}` : 'lendo…'}
          </p>
        </div>
        <button type="button" onClick={() => void refresh(true)} disabled={busy} aria-label="Sincronizar com o relógio"
          className="h-11 shrink-0 rounded-lg bg-surface-2 px-3 text-sm font-semibold disabled:opacity-50">
          {busy ? 'Lendo…' : 'Sincronizar'}
        </button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Sono" testId="sono-da-noite" value={night ? hours(night.asleepMin) : '—'}
          sub={night ? (night.start > 0 ? `${clock(night.start)} às ${clock(night.end)}` : 'esta noite') : 'sem dados'} />
        <Stat label="Passos hoje" testId="passos-de-hoje" value={steps === null ? '—' : formatNumber(steps)}
          sub={stepsAvg !== null ? `média ${formatNumber(stepsAvg)}` : undefined} />
        <Stat label="Batimentos" testId="batimentos-24h" value={heart.value} sub={heart.sub || undefined} />
      </div>
      {phases && <p className="mt-2 text-xs text-muted">Sono: {phases}</p>}

      {stale && lastAt !== null && (
        <p role="status" className="mt-2 rounded-xl bg-surface-2 p-2 text-sm">
          O relógio não passa dados desde {whenText(lastAt).replace(/^às /, '')}. {appName ? `Abra o ${appName} para sincronizar.` : 'Abra o app do relógio para sincronizar.'}
        </p>
      )}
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
      {nothing && ready && !busy && (
        <p className="mt-2 text-sm text-muted">
          Nada chegou ainda. Quem passa os dados do relógio para o Health Connect é {appName ? `o ${appName}` : 'o app do relógio'}: abra ele para sincronizar e volte aqui.
        </p>
      )}

      <WatchSessions />

      {appName && ((stale || nothing) ? (
        <button type="button" onClick={() => void openApp()} className="mt-3 h-11 w-full rounded-xl bg-surface-2 text-sm font-semibold">
          Abrir o {appName} para sincronizar o relógio
        </button>
      ) : (
        <button type="button" onClick={() => void openApp()} className="mt-3 h-11 text-sm font-semibold text-primary">
          Abrir o {appName}
        </button>
      ))}
      {openError && <p role="alert" className="mt-1 text-xs">{openError}</p>}
    </section>
  );
}
