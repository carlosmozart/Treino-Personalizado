// Progresso › Estatísticas: o sono por noite e os passos por dia das últimas 4 semanas, lidos do
// Health Connect quando o cartão abre, e o volume do treino depois de noites curtas e boas. Só no
// APK, com "Ler do relógio" ligado; os dados não vão para o backup.
import { useEffect, useState } from 'react';
import { addDays, toDateKey, type DateKey } from '../../domain/dates';
import { durationText } from '../../domain/watch';
import {
  MIN_SLEEP_WORKOUTS, SLEEP_VS_WORKOUT_DAYS, sleepByDay, sleepVsWorkout, summarize, TREND_DAYS, trendDays
} from '../../domain/watch-trends';
import { healthConnectExists, hcSleep, hcSteps } from '../../platform/health-connect';
import { useAppStore } from '../../store';
import { formatNumber } from '../../ui/format';
import { AHEAD_MS, errorText, useWatch } from './watch-store';

interface Loaded { day: DateKey; at: number; sleep: Map<DateKey, number | null>; steps: Map<DateKey, number | null>; errors: string[] }
/** A última leitura: trocar de aba e voltar não lê tudo de novo (por 10 min). */
let cache: Loaded | null = null;
const FRESH_MS = 10 * 60_000;

async function load(sleepOk: boolean, stepsOk: boolean): Promise<Loaded> {
  const today = toDateKey(new Date());
  const errors: string[] = [];
  let sleep = new Map<DateKey, number | null>(), steps = new Map<DateKey, number | null>();
  if (sleepOk) {
    try {
      const sessions = await hcSleep(new Date(`${addDays(today, -SLEEP_VS_WORKOUT_DAYS)}T12:00:00`).getTime(), Date.now() + AHEAD_MS);
      sleep = sleepByDay(sessions, trendDays(today, SLEEP_VS_WORKOUT_DAYS));
    } catch (e) { errors.push(`Sono: ${errorText(e)}`); }
  }
  if (stepsOk) {
    try {
      const days = await hcSteps(addDays(today, -(TREND_DAYS - 1)), addDays(today, 1));
      steps = new Map(days.map(d => [d.date, d.count]));
    } catch (e) { errors.push(`Passos: ${errorText(e)}`); }
  }
  return { day: today, at: Date.now(), sleep, steps, errors };
}

const hm = (min: number) => min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
const dm = (d: DateKey) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function Bars({ days, values, max, tone, label, guide }: {
  days: DateKey[]; values: (number | null)[]; max: number; tone: (v: number) => string; label: string; guide?: { at: number; text: string }
}) {
  return (
    <div>
      <div className="relative mt-2 flex h-20 items-end gap-[2px]" role="img" aria-label={label}>
        {guide && (
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-faint/60" style={{ bottom: `${(guide.at / max) * 80}px` }}>
            <span className="absolute -top-4 right-0 text-[10px] text-faint">{guide.text}</span>
          </div>
        )}
        {values.map((v, i) => (
          <span key={days[i]} className={`flex-1 rounded-t-sm ${v ? tone(v) : 'bg-surface-2'}`}
            style={{ height: `${v ? Math.max(3, (Math.min(v, max) / max) * 80) : 3}px` }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-faint">
        <span>{dm(days[0]!)}</span><span>{dm(days[Math.floor(days.length / 2)]!)}</span><span>hoje</span>
      </div>
    </div>
  );
}

export function WatchTrendsCard() {
  const on = useAppStore(s => !!s.data?.settings.watch?.read);
  const workouts = useAppStore(s => s.data?.workouts);
  const granted = useWatch(s => s.granted);
  const sleepOk = granted.includes('sleep'), stepsOk = granted.includes('steps');
  const [got, setGot] = useState<Loaded | null>(() => cache && cache.day === toDateKey(new Date()) && Date.now() - cache.at < FRESH_MS ? cache : null);
  const [busy, setBusy] = useState(false);
  const exists = healthConnectExists();
  const read = async () => {
    setBusy(true);
    try { cache = await load(sleepOk, stepsOk); setGot(cache); } finally { setBusy(false); }
  };
  useEffect(() => {
    if (on && exists && (sleepOk || stepsOk) && !got) void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, exists, sleepOk, stepsOk]);
  if (!on || !exists) return null;

  const today = toDateKey(new Date());
  const days = trendDays(today);
  const sleepVals = days.map(d => got?.sleep.get(d) ?? null);
  const stepVals = days.map(d => got?.steps.get(d) ?? null);
  const sleep = summarize(sleepVals);
  const steps = summarize(stepVals);
  const short = sleepVals.filter(v => v !== null && v > 0 && v < 360).length;
  const bestStepDay = steps.best !== null ? days[stepVals.indexOf(steps.best)] : undefined;
  const vs = got && workouts ? sleepVsWorkout(workouts, got.sleep, today) : null;

  return (
    <section aria-label="Sono e passos" className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-bold">Sono e passos</h2>
          <p className="text-xs text-muted">Do relógio, nas últimas 4 semanas</p>
        </div>
        <button type="button" onClick={() => void read()} disabled={busy} className="h-9 shrink-0 rounded-lg bg-surface-2 px-3 text-sm font-semibold disabled:opacity-50">
          {busy ? 'Lendo…' : 'Atualizar'}
        </button>
      </div>
      {!sleepOk && !stepsOk && <p className="mt-2 text-sm text-muted">Falta liberar o sono e os passos no Health Connect (Perfil › Relógio).</p>}
      {got?.errors.map(e => <p key={e} role="alert" className="mt-2 text-xs">{e}</p>)}

      {sleepOk && (
        <div className="mt-3">
          <p className="text-sm font-semibold">Sono</p>
          <p className="text-sm text-muted" data-testid="sono-media">
            {!got ? 'Lendo…' : sleep.avg === null ? 'Nenhuma noite gravada pelo relógio nessas semanas.'
              : `Média de ${hm(sleep.avg)} por noite em ${sleep.count} ${sleep.count === 1 ? 'noite' : 'noites'}${short ? ` · ${short} com menos de 6 h (em laranja)` : ''}`}
          </p>
          {got && sleep.count > 0 && (
            <Bars days={days} values={sleepVals} max={600} guide={{ at: 420, text: '7 h' }}
              tone={v => (v < 360 ? 'bg-warning' : 'bg-primary/60')}
              label={`Sono por noite nas últimas 4 semanas, média ${durationText(sleep.avg ?? 0)}`} />
          )}
        </div>
      )}

      {stepsOk && (
        <div className="mt-4">
          <p className="text-sm font-semibold">Passos</p>
          <p className="text-sm text-muted" data-testid="passos-media">
            {!got ? 'Lendo…' : steps.avg === null ? 'Nenhum passo gravado nessas semanas.'
              : `Média de ${formatNumber(steps.avg)} por dia${steps.best !== null && bestStepDay ? ` · melhor: ${formatNumber(steps.best)} em ${dm(bestStepDay)}` : ''}`}
          </p>
          {got && steps.count > 0 && (
            <Bars days={days} values={stepVals} max={Math.max(1, steps.best ?? 1)} tone={() => 'bg-primary/60'}
              label={`Passos por dia nas últimas 4 semanas, média ${formatNumber(steps.avg ?? 0)}`} />
          )}
        </div>
      )}

      {sleepOk && vs && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-sm font-semibold">Sono e treino</p>
          {vs.n < MIN_SLEEP_WORKOUTS ? (
            <p className="mt-1 text-sm text-muted" data-testid="sono-e-treino">
              Para comparar, faltam treinos com o sono da noite anterior gravado pelo relógio ({vs.n} de {MIN_SLEEP_WORKOUTS}).
            </p>
          ) : (
            <ul aria-label="Volume do treino por noite de sono" className="mt-1 space-y-1 text-sm" data-testid="sono-e-treino">
              {vs.bands.filter(b => b.n > 0).map(b => (
                <li key={b.id} className="flex justify-between gap-2">
                  <span>Depois de {b.label.toLowerCase()} <span className="text-muted">({b.n} {b.n === 1 ? 'treino' : 'treinos'})</span></span>
                  <span className={b.change === null ? 'text-faint' : b.change >= 0 ? 'font-semibold text-success' : 'font-semibold text-warning'}>
                    {b.change === null ? 'poucos treinos' : b.change === 0 ? 'no normal' : `${b.change > 0 ? '+' : ''}${b.change}% de volume`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-faint">Cada treino é comparado com a média dos outros com o mesmo nome nos últimos 6 meses. Mostra uma tendência, não uma regra.</p>
        </div>
      )}
    </section>
  );
}
