import { useMemo, useState, type ReactNode } from 'react';
import { exerciseOutlook, nextTime, type Outlook } from '../../domain/exercise-outlook';
import { setText } from '../../domain/load';
import { bodyWeightAt, entryVolume, exerciseProgress, exercisesInHistory, sessionsOf, workSets } from '../../domain/workouts';
import { liftOf, repRecords, strengthLevel, LEVELS } from '../../domain/strength-levels';
import { toDateKey } from '../../domain/dates';
import { MergeExerciseButton } from './MergeExerciseSheet';
import { normalizeExerciseName } from '../../domain/text';
import { bestE1rm, e1rmRange, weightForReps } from '../../domain/strength';
import { NumberField } from '../../ui/NumberField';
import { formatNumber } from '../../ui/format';
import { useAppStore } from '../../store';
import { MAX_KEY_LIFTS, splitKeyLifts, toggleKeyLift } from '../../domain/key-lifts';
import { isAssisted } from '../../domain/assisted';
import { useVolumeOptions } from '../../hooks/use-volume-options';
import { LineChart } from '../../ui/LineChart';
import { shortDate } from '../../ui/format';
import type { Workout } from '../../domain/model';

const NO_WORKOUTS: Workout[] = [];

/** Evolução por exercício: melhor carga (ou minutos) por sessão e a lista das sessões. */
type Metric = 'e1rm' | 'weight' | 'reps' | 'volume' | 'rel';
const METRICS: Record<Metric, { label: string; unit: string }> = {
  e1rm: { label: '1RM estimado', unit: 'kg' },
  // T21: o 1RM estimado dividido pelo peso do corpo daquele dia
  rel: { label: '× peso do corpo', unit: '×' },
  weight: { label: 'Melhor carga', unit: 'kg' },
  reps: { label: 'Mais reps', unit: 'reps' },
  volume: { label: 'Volume', unit: 'kg' }
};

// O exercício e a medida escolhidos no Progresso ficam guardados: sair da aba e voltar não perde a escolha.
const CHOICE_KEY = 'tp-evolucao-escolha';
function savedChoice(): { key?: string; metric?: Metric } {
  try { return JSON.parse(localStorage.getItem(CHOICE_KEY) ?? '{}') as { key?: string; metric?: Metric }; } catch { return {}; }
}
function saveChoice(choice: { key?: string; metric?: Metric | null }) {
  try { localStorage.setItem(CHOICE_KEY, JSON.stringify({ ...savedChoice(), ...choice })); } catch { /* sem espaço: só não lembra */ }
}

export function ExerciseProgressCard({ initialKey }: { initialKey?: string }) {
  const workouts = useAppStore(s => s.data?.workouts) ?? NO_WORKOUTS;
  const volumeOpts = useVolumeOptions();
  const profile = useAppStore(s => s.data?.profile);
  const list = exercisesInHistory(workouts);
  // no treino (initialKey) abre no exercício do cartão e não mexe na escolha do Progresso
  const remember = initialKey === undefined;
  const [key, setKeyState] = useState(() => initialKey ?? savedChoice().key ?? '');
  const [metric, setMetricState] = useState<Metric | null>(() => (remember ? savedChoice().metric ?? null : null));
  const setKey = (k: string) => { setKeyState(k); if (remember) saveChoice({ key: k }); };
  const setMetric = (m: Metric | null) => { setMetricState(m); if (remember) saveChoice({ metric: m }); };
  const [reps, setReps] = useState(10);
  const run = useAppStore(s => s.run);
  const keyLifts = useAppStore(s => s.data?.settings.keyLifts);
  // Y30: os principais vêm primeiro e abrem o cartão quando nada foi escolhido ainda
  const { pinned, rest } = splitKeyLifts(list, keyLifts);
  const selected = list.find(e => e.key === key) ?? pinned[0] ?? list[0];
  if (!selected) return null;
  const isPinned = pinned.some(e => e.key === selected.key);
  const points = exerciseProgress(workouts, selected.key);
  const cardio = workouts.some(w => w.entries.some(e => e.key === selected.key && e.mode === 'cardio'));
  // B4: por tempo, o gráfico é dos segundos (vale o tipo da última vez)
  const timed = sessionsOf(workouts, selected.key).at(-1)?.entry.mode === 'time';
  // M3: 1RM estimado por sessão (só séries até 12 reps), com a série que o gerou
  const e1rms = cardio ? [] : sessionsOf(workouts, selected.key).flatMap(({ workout, entry }) => {
    const b = bestE1rm(entry);
    return b ? [{ date: workout.date, value: b.value, set: b.set }] : [];
  });
  // M43: mais repetições numa série e volume da sessão, além de carga e 1RM
  const repsPts = cardio ? [] : sessionsOf(workouts, selected.key).flatMap(({ workout, entry }) => {
    if ((entry.mode === 'time') !== timed) return [];
    const r = Math.max(0, ...workSets(entry).map(x => x.reps));
    return r > 0 ? [{ date: workout.date, value: r }] : [];
  });
  const volumePts = cardio ? [] : sessionsOf(workouts, selected.key).flatMap(({ workout, entry }) => {
    const v = Math.round(entryVolume(entry, volumeOpts, workout.date));
    return v > 0 ? [{ date: workout.date, value: v }] : [];
  });
  const weightPts = points.filter(p => p.value > 0);
  const sortedWeighIns = profile ? [...profile.weighIns].sort((a, b) => a.date.localeCompare(b.date)) : [];
  const relPts = profile && (sortedWeighIns.length || profile.weightKg) ? e1rms.flatMap(p => {
    const body = bodyWeightAt({ weighIns: sortedWeighIns, weightKg: profile.weightKg }, p.date);
    return body ? [{ date: p.date, value: Math.round((p.value / body) * 100) / 100 }] : [];
  }) : [];
  const series: Record<Metric, { date: string; value: number }[]> = { e1rm: e1rms, weight: weightPts, reps: repsPts, volume: volumePts, rel: relPts };
  const available = (Object.keys(METRICS) as Metric[]).filter(m => series[m].length > 0).sort((a, b) => (timed ? Number(b === 'reps') - Number(a === 'reps') : 0));
  // padrão: 1RM; sem carga (peso do corpo), as repetições
  const shown: Metric = metric && available.includes(metric) ? metric : (available[0] ?? 'weight');
  const charted = cardio ? weightPts : series[shown];
  const best = e1rms.reduce<(typeof e1rms)[number] | null>((m, p) => (!m || p.value > m.value ? p : m), null);
  // Y39: de quanto a quanto vão as fórmulas na série do melhor 1RM
  const range = best ? e1rmRange(best.set.weight, best.set.reps) : null;
  const unit = cardio ? 'min' : timed && shown === 'reps' ? 's' : METRICS[shown].unit;
  // KT05: no assistido os quilos são ajuda, e a linha que desce é melhora
  const assisted = isAssisted(selected.name);
  const metricLabel = (m: Metric) => (m === 'weight' && assisted ? 'Ajuda' : m === 'reps' && timed ? 'Maior tempo' : METRICS[m].label);
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Evolução por exercício</h2>
      {remember && pinned.length > 0 && (
        <div role="group" aria-label="Exercícios principais" className="mt-2 flex gap-1 overflow-x-auto pb-1">
          {pinned.map(e => (
            <button key={e.key} type="button" aria-pressed={selected.key === e.key} onClick={() => setKey(e.key)}
              className={`h-11 shrink-0 rounded-full px-3 text-xs font-semibold ${selected.key === e.key ? 'bg-primary text-white' : 'bg-surface-2 text-muted'}`}>{e.name}</button>
          ))}
        </div>
      )}
      <label className="mt-2 block text-sm font-semibold text-muted">Exercício
        <select value={selected.key} onChange={e => setKey(e.target.value)}
          className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink">
          {pinned.length > 0 ? (
            <>
              <optgroup label="Principais">{pinned.map(e => <option key={e.key} value={e.key}>{e.name} ({e.sessions})</option>)}</optgroup>
              <optgroup label="Todos">{rest.map(e => <option key={e.key} value={e.key}>{e.name} ({e.sessions})</option>)}</optgroup>
            </>
          ) : list.map(e => <option key={e.key} value={e.key}>{e.name} ({e.sessions})</option>)}
        </select>
      </label>
      {remember && (
        <button type="button" aria-pressed={isPinned} disabled={!isPinned && pinned.length >= MAX_KEY_LIFTS}
          onClick={() => run((d, now) => toggleKeyLift(d, selected.key, now))}
          className="mt-2 h-11 rounded-xl bg-surface-2 px-3 text-sm font-semibold disabled:opacity-50">
          {isPinned ? '★ Principal (tocar para soltar)' : pinned.length >= MAX_KEY_LIFTS ? `Já são ${MAX_KEY_LIFTS} principais` : '☆ Fixar como principal'}
        </button>
      )}
      {!cardio && <OutlookBlock name={selected.name} exerciseKey={selected.key} withNext={remember} />}
      {!cardio && available.length > 1 && (
        <div role="group" aria-label="Medida do gráfico" className="mt-3 flex flex-wrap gap-1">
          {available.map(id => (
            <button key={id} type="button" aria-pressed={shown === id} onClick={() => setMetric(id)}
              className={`h-11 rounded-lg px-3 text-xs font-semibold ${shown === id ? 'bg-primary text-white' : 'bg-surface-2 text-muted'}`}>{metricLabel(id)}</button>
          ))}
        </div>
      )}
      <div className="mt-3">
        <LineChart unit={unit} points={charted.map(p => ({ label: shortDate(p.date), value: p.value, date: p.date }))}
          summary={`${selected.name}: ${cardio ? 'minutos' : metricLabel(shown).toLowerCase()} em ${charted.length} sessões, de ${charted[0]?.value ?? 0} a ${charted.at(-1)?.value ?? 0} ${unit}`} />
      </div>
      {assisted && !cardio && shown === 'weight' && <p className="mt-1 text-xs text-muted">Ajuda da melhor série de cada treino: quanto menor, mais forte.</p>}
      {best && (
        <div className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
          <p><strong>{best.set.reps === 1 ? '1RM registrado' : '1RM estimado'}: {formatNumber(best.value)} kg</strong>{range && <span className="text-faint" aria-label={`faixa entre as fórmulas: de ${formatNumber(range.low)} a ${formatNumber(range.high)} kg`}> ({formatNumber(range.low)}–{formatNumber(range.high)})</span>} <span className="text-muted">({formatNumber(best.set.weight)} kg × {best.set.reps}{best.set.rpe ? `, RPE ${formatNumber(best.set.rpe)}` : ''} em {shortDate(best.date)})</span></p>
          {/* KT09: a conta e a ressalva ficam para quem quer ver */}
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary">Calculadora e como é estimado</summary>
          <div className="flex items-center gap-2">
            <span className="text-muted">Para</span>
            <span className="w-16 shrink-0"><NumberField label="Repetições para a calculadora" value={reps} onChange={n => setReps(Math.min(12, Math.max(1, Math.round(n))))} /></span>
            <span className="text-muted">reps:</span>
            <strong className="whitespace-nowrap">{formatNumber(weightForReps(best.value, reps))} kg</strong>
          </div>
          <p className="mt-1 text-xs text-faint">Estimativa pela fórmula de Epley, só com séries de até 12 repetições. Entre parênteses, o quanto outras fórmulas discordam nessas repetições; não é margem de erro. Uma série de 1 vale a carga feita, mesmo que desse para mais.</p>
          </details>
        </div>
      )}
      {best && <LevelLine name={selected.name} oneRm={best.value} profile={profile} />}
      {!cardio && <RepRecordsTable workouts={workouts} exerciseKey={selected.key} />}
      <ul className="mt-3 divide-y divide-line text-sm">
        {[...points].reverse().slice(0, 10).map(p => (
          <li key={`${p.workoutId}-${p.date}`} className="flex justify-between gap-3 py-2">
            <span className="text-muted">{shortDate(p.date)}</span>
            <span>{p.label}</span>
          </li>
        ))}
      </ul>
      {/* V10: nomes duplicados do mesmo exercício */}
      <MergeExerciseButton name={selected.name} onMerged={to => setKey(normalizeExerciseName(to))} />
    </section>
  );
}

const TREND: Record<NonNullable<Outlook['before']>['trend'], { text: string; tone: string }> = {
  up: { text: '↑ Melhor que a anterior', tone: 'text-success' },
  same: { text: '= Igual à anterior', tone: 'text-muted' },
  down: { text: '↓ Abaixo da anterior', tone: 'text-warning' },
  first: { text: '', tone: '' }
};

/** KT09: a última vez contra a anterior, o recorde e o que vem no próximo treino, antes do gráfico. */
function OutlookBlock({ name, exerciseKey, withNext }: { name: string; exerciseKey: string; withNext: boolean }) {
  const data = useAppStore(s => s.data);
  const today = toDateKey(new Date());
  const outlook = useMemo(() => (data ? exerciseOutlook(data.workouts, exerciseKey) : null), [data, exerciseKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `today` está aqui para recalcular na virada do dia
  const next = useMemo(() => (data && withNext ? nextTime(data, exerciseKey, new Date()) : null), [data, exerciseKey, withNext, today]);
  if (!outlook) return null;
  const { last, before, record } = outlook;
  const text = (set: { weight: number; reps: number }) => setText({ name, mode: last.mode }, set);
  return (
    <div data-testid="resumo-do-exercicio" className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
      <dl className="space-y-2">
        <Line term={`Última vez, ${shortDate(last.date)}`} value={text(last.set)}>
          {before && <span className="text-muted"><span className={`font-semibold ${TREND[before.trend].tone}`}>{TREND[before.trend].text}</span> ({text(before.set)})</span>}
        </Line>
        <Line term={`${record.label}, ${shortDate(record.date)}`} value={text(record.set)} />
        {next && <Line term={`Próxima vez, ${next.dayName}`} value={next.text}>{next.reason && <span className="text-muted">{next.reason}</span>}</Line>}
      </dl>
    </div>
  );
}

function Line({ term, value, children }: { term: string; value: string; children?: ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{term}</dt>
      <dd><span className="block text-base font-bold tabular-nums">{value}</span>{children}</dd>
    </div>
  );
}

/** V9: nível de força nos levantamentos principais, pelo 1RM estimado ÷ peso do corpo. */
function LevelLine({ name, oneRm, profile }: { name: string; oneRm: number; profile: { weighIns: { date: string; weight: number }[]; weightKg: number | null; sex: import('../../domain/health').Sex } | undefined }) {
  const lift = liftOf(name);
  if (!lift || !profile) return null;
  const body = bodyWeightAt({ weighIns: [...profile.weighIns].sort((a, b) => a.date.localeCompare(b.date)), weightKg: profile.weightKg }, toDateKey(new Date()));
  if (!body) return <p className="mt-3 text-sm text-muted">Registre o seu peso para ver o nível de força neste exercício.</p>;
  if (!profile.sex) return <p className="mt-3 text-sm text-muted">Informe o sexo no Perfil para ver o nível de força: a referência é diferente para cada um.</p>;
  const v = strengthLevel(lift, oneRm, body, profile.sex);
  if (!v) return null;
  const step = LEVELS.indexOf(v.level);
  return (
    <div className="mt-3 rounded-xl bg-surface-2 p-3 text-sm" data-testid="nivel-de-forca">
      <p><strong>Nível de força: {v.level}</strong> <span className="text-muted">({formatNumber(v.ratio)}× o peso do corpo)</span></p>
      <div className="mt-2 grid grid-cols-5 gap-1" aria-hidden="true">
        {LEVELS.map((l, i) => <span key={l} className={`h-1.5 rounded-full ${i <= step ? 'bg-primary' : 'bg-page'}`} />)}
      </div>
      {v.next && <p className="mt-1 text-muted">{v.next.level} a partir de {formatNumber(v.next.kg)} kg de 1RM estimado.</p>}
      <p className="mt-1 text-xs text-faint">Referência geral para adultos; varia com a idade e o tempo de treino.</p>
    </div>
  );
}

/** W16: a maior carga para 1 a 12 repetições; sem marca, em cinza, o que o 1RM estimado diz. */
function RepRecordsTable({ workouts, exerciseKey }: { workouts: readonly Workout[]; exerciseKey: string }) {
  const rows = repRecords(workouts, exerciseKey);
  if (!rows.length) return null;
  return (
    <details className="mt-3 rounded-xl bg-surface-2 px-3 text-sm open:pb-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Recordes por repetição</summary>
      <table className="w-full tabular-nums">
        <thead><tr className="text-left text-xs text-muted"><th className="font-semibold">Reps</th><th className="font-semibold">Carga</th><th className="font-semibold">Quando</th></tr></thead>
        <tbody>
          {rows.filter(r => r.weight !== null || r.estimate !== null).map(r => (
            <tr key={r.reps} className="border-t border-line">
              <td className="py-1">{r.reps}</td>
              {r.weight !== null
                ? <><td className="py-1 font-semibold">{formatNumber(r.weight)} kg</td><td className="py-1 text-muted">{shortDate(r.date!)}</td></>
                : <><td className="py-1 text-faint">~{formatNumber(r.estimate ?? 0)} kg</td><td className="py-1 text-faint">estimado</td></>}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
