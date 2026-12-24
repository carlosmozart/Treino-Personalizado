import { useState } from 'react';
import { weeklyWeights } from '../../domain/home';
import { weightPace } from '../../domain/weight-pace';
import { toDateKey } from '../../domain/dates';
import { MeasurementsCard } from './MeasurementsCard';
import { PhotosCard } from './photos/PhotosCard';
import { achievementList, startWeightGoal } from '../../domain/achievements';
import { logWeight, removeWeighIn } from '../../domain/actions';
import { SwipeRow } from '../../ui/SwipeRow';
import { LineChart } from '../../ui/LineChart';
import { goalProgress } from '../../domain/body-goal';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';
import { NumberField } from '../../ui/NumberField';
import { Sheet } from '../../ui/Sheet';
import { formatNumber, shortDate } from '../../ui/format';

/** Meta de peso com marcos e conquistas. */
export function GoalsView() {
  const data = useAppStore(s => s.data);
  const [filter, setFilter] = useState<'all' | 'done' | 'todo'>('all');
  if (!data) return null;
  const list = achievementList(data);
  const unlocked = list.filter(a => a.unlockedAt).length;
  const ordered = [...list].filter(a => filter === 'all' || (filter === 'done') === !!a.unlockedAt).sort((a, b) => Number(!!b.unlockedAt) - Number(!!a.unlockedAt) || b.current / b.target - a.current / a.target);
  return (
    <div className="mt-4 space-y-4">
      <WeightGoalCard />
      <WeighInsCard />
      <MeasurementsCard />
      <PhotosCard />
      <section className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">Conquistas</h2>
          <span className="text-sm text-muted" data-testid="conquistas">{unlocked}/{list.length}</span>
        </div>
        <div role="group" aria-label="Filtrar conquistas" className="mt-3 flex gap-1">
          {([['all', 'Todas'], ['done', 'Desbloqueadas'], ['todo', 'Bloqueadas']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
              className={`h-11 rounded-lg px-3 text-xs font-semibold ${filter === id ? 'bg-primary text-white' : 'bg-surface-2 text-muted'}`}>{label}</button>
          ))}
        </div>
        {ordered.length === 0 && <p className="mt-3 text-sm text-muted">{filter === 'done' ? 'Nenhuma conquista ainda — a primeira vem no primeiro check-in.' : 'Todas desbloqueadas!'}</p>}
        <ul className="mt-3 space-y-3">
          {ordered.map(a => (
            <li key={a.id} className={`flex gap-3 ${a.unlockedAt ? '' : 'opacity-70'}`}>
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${a.unlockedAt ? 'bg-warning/20 text-warning' : 'bg-surface-2 text-faint'}`}>
                <Icon name="trofeu" className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.name}</p>
                <p className="text-sm text-muted">{a.desc}</p>
                {a.unlockedAt ? <p className="text-xs font-semibold text-warning">Desbloqueada em {shortDate(a.unlockedAt)}</p> : a.target > 1 && (
                  <div className="mt-1 flex items-center gap-2 text-xs text-faint">
                    <span className="h-1.5 flex-1 rounded-full bg-surface-2"><span className="block h-1.5 rounded-full bg-primary" style={{ width: `${(a.current / a.target) * 100}%` }} /></span>
                    {Math.floor(a.current).toLocaleString('pt-BR')}/{a.target.toLocaleString('pt-BR')}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function WeightGoalCard() {
  const profile = useAppStore(s => s.data?.profile);
  const run = useAppStore(s => s.run);
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(0);
  if (!profile) return null;
  const current = profile.weighIns[profile.weighIns.length - 1]?.weight ?? profile.weightKg;
  const goal = profile.weightGoal;
  const progress = goal && current ? goalProgress(goal.startWeight, current, goal.targetWeight) : null;
  const openSheet = () => { setTarget(goal?.targetWeight ?? profile.targetWeightKg ?? current ?? 0); setOpen(true); };

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">Meta de peso</h2>
        {current && <button type="button" onClick={openSheet} className="h-11 rounded-xl bg-surface-2 px-4 font-semibold">{goal ? 'Nova meta' : 'Definir meta'}</button>}
      </div>
      {!current ? <p className="mt-2 text-sm text-muted">Registre seu peso na tela de Início para criar uma meta.</p>
        : !goal || !progress ? <p className="mt-2 text-sm text-muted">Seu peso já está registrado; falta só o peso que você quer atingir. Toque em “Definir meta”.</p> : (
          <>
            <p className="mt-2 text-sm text-muted">{formatNumber(goal.startWeight)} kg → {formatNumber(goal.targetWeight)} kg · desde {shortDate(goal.startedAt)}</p>
            <p className="mt-1 text-3xl font-black">{Math.round(progress.percent)}%</p>
            <p className="text-sm text-muted">{progress.maintenance ? 'Meta de manutenção' : `faltam ${formatNumber(progress.remaining)} kg`}</p>
            <ol className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
              {progress.checkpoints.map(c => {
                const date = goal.checkpoints?.[c.percent];
                return (
                  <li key={c.percent} className={`rounded-xl p-2 ${c.reached || date ? 'bg-success/20 text-success' : 'bg-surface-2 text-muted'}`}>
                    <span className="block font-bold">{c.percent}%</span>
                    <span className="block">{formatNumber(Math.round(c.weight * 10) / 10)} kg</span>
                    {date && <span className="block">{shortDate(date)}</span>}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      <Sheet title="Meta de peso" open={open} onClose={() => setOpen(false)}>
        <p className="text-sm text-muted">A meta começa do seu peso atual ({formatNumber(current ?? 0)} kg).</p>
        <label className="mt-3 block text-sm font-semibold text-muted">Peso desejado (kg)
          <NumberField label="Peso desejado em kg" decimal value={target} onChange={setTarget} className="mt-1" />
        </label>
        <button type="button" onClick={() => { run((d, now) => startWeightGoal(d, target, now)); setOpen(false); }}
          className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">Começar meta</button>
      </Sheet>
    </section>
  );
}

/** Histórico de peso com opção de apagar uma pesagem errada. */
function WeighInsCard() {
  const profile = useAppStore(s => s.data?.profile);
  const weekStart = useAppStore(s => s.data?.settings.weekStart ?? 'seg');
  const run = useAppStore(s => s.run);
  const swipe = useAppStore(s => s.data?.settings.swipeSets ?? true);
  const [all, setAll] = useState(false);
  // T18: apaga na hora e dá alguns segundos para desfazer (a pesagem volta igual)
  const [removed, setRemoved] = useState<{ date: string; weight: number; timer: number } | null>(null);
  const removeWithUndo = (w: { date: string; weight: number }) => {
    if (removed) clearTimeout(removed.timer);
    run((d, now) => removeWeighIn(d, w.date, now));
    setRemoved({ ...w, timer: window.setTimeout(() => setRemoved(null), 6000) });
  };
  const undo = () => {
    if (!removed) return;
    clearTimeout(removed.timer);
    run((d, now) => logWeight(d, removed.weight, removed.date, now));
    setRemoved(null);
  };
  const undoBar = removed && (
    <div role="status" className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-1 text-sm">
      <span>Pesagem de {shortDate(removed.date)} apagada.</span>
      <button type="button" onClick={undo} className="h-11 px-2 font-bold text-info">Desfazer</button>
    </div>
  );
  if (!profile || !profile.weighIns.length) return undoBar ? <section className="rounded-2xl border border-line bg-surface p-4"><h2 className="font-bold">Pesagens</h2>{undoBar}</section> : null;
  const list = [...profile.weighIns].reverse();
  const shown = all ? list : list.slice(0, 5);
  const target = profile.weightGoal?.targetWeight ?? profile.targetWeightKg ?? undefined;
  const weeks = weeklyWeights(profile.weighIns, weekStart);
  // T15: tendência das últimas 3 semanas contra o ritmo da meta
  const pace = weightPace(profile.weighIns, toDateKey(new Date()), profile.weightGoal);
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Pesagens</h2>
      <div className="mt-2">
        <LineChart unit="kg" {...(target ? { reference: target } : {})}
          points={profile.weighIns.map(w => ({ label: shortDate(w.date), value: w.weight, date: w.date }))}
          summary={`Peso em ${profile.weighIns.length} pesagens, de ${formatNumber(profile.weighIns[0]!.weight)} a ${formatNumber(list[0]!.weight)} kg`} />
      </div>
      <ul className="mt-2 divide-y divide-line text-sm">
        {shown.map(w => (
          // N15: deslizar para a esquerda também apaga, com o mesmo Desfazer
          <SwipeRow key={w.date} enabled={swipe} onDelete={() => removeWithUndo(w)} outerClassName="rounded-none" className="flex items-center justify-between gap-3 pl-1">
            <span className="text-muted">{shortDate(w.date)}</span>
            <span className="flex items-center gap-1 font-semibold">{formatNumber(w.weight)} kg
              <button type="button" aria-label={`Apagar pesagem de ${shortDate(w.date)}`} className="flex size-11 items-center justify-center text-muted"
                onClick={() => removeWithUndo(w)}>
                <Icon name="lixo" className="size-5" />
              </button>
            </span>
          </SwipeRow>
        ))}
      </ul>
      {undoBar}
      {list.length > 5 && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1 h-11 font-semibold text-primary">{all ? 'Mostrar menos' : `Ver todas (${list.length})`}</button>
      )}
      {pace && (
        <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm" data-testid="ritmo-do-peso">
          <span className="font-semibold">Ritmo das últimas 3 semanas: {pace.kgPerWeek > 0 ? '+' : pace.kgPerWeek < 0 ? '−' : ''}{formatNumber(Math.abs(pace.kgPerWeek))} kg por semana</span>
          {' '}({pace.pctPerWeek > 0 ? '+' : pace.pctPerWeek < 0 ? '−' : ''}{formatNumber(Math.abs(pace.pctPerWeek))}% do peso) ·{' '}
          <span className={`font-semibold ${pace.status === 'no ritmo' || pace.status === 'estável' ? 'text-success' : pace.status === 'rápido demais' ? 'text-warning' : 'text-muted'}`}>{pace.status}</span>
          {pace.range && <span className="block text-xs text-muted">Referência para a sua meta: {pace.range}. A conta usa a tendência das pesagens, não a última.</span>}
        </p>
      )}
      {/* M38: o peso do dia oscila; a média da semana mostra a tendência */}
      {weeks.length > 1 && (
        <>
          <h3 className="mt-3 text-sm font-bold">Por semana</h3>
          <ul className="mt-1 divide-y divide-line text-sm">
            {weeks.slice(-6).reverse().map(w => (
              <li key={w.monday} className="flex min-h-11 items-center justify-between gap-3">
                <span className="text-muted">Semana de {shortDate(w.monday)} · {w.count === 1 ? '1 pesagem' : `${w.count} pesagens`}</span>
                <span className="text-right tabular-nums">
                  <span className="font-semibold">{formatNumber(w.average)} kg</span>
                  {w.change !== null && w.change !== 0 && <span className="ml-2 text-muted">{w.change > 0 ? '+' : '−'}{formatNumber(Math.abs(w.change))}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
