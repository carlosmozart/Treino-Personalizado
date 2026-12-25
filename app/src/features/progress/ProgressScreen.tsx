import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { withoutWeekday } from '../../domain/text';
import { heartText, setHeartOff } from '../../domain/watch';
import { originName } from '../watch/origin';
import { visibleCards, type ProgressCardId } from '../../domain/progress-layout';
import { ProgressLayoutSheet, useProgressLayout } from './ProgressLayoutSheet';
import { WeeklySetsCard } from './WeeklySetsCard';
import { ReopenButton } from '../workout/WorkoutExtras';
import { bestsBefore, recordLabel, trophiesFor } from '../../domain/set-records';
import { ChallengesCard } from './ChallengesCard';
import { previousWorkSets, setTrends, TREND_ARROW } from '../../domain/set-compare';
import { YearReviewLinks } from '../year-review/YearReview';
import { deleteWorkout, restoreWorkout } from '../../domain/actions';
import { SwipeRow } from '../../ui/SwipeRow';
import { isAssisted } from '../../domain/assisted';
import { fromDateKey } from '../../domain/dates';
import type { Workout, WorkoutEntry } from '../../domain/model';
import { heatmap, historyByMonth, muscleBalance, statsSummary, untrainedGroups, weeklyVolume, type HeatLevel } from '../../domain/stats';
import { LibrarySheet } from '../plan/LibrarySheet';
import { describeEntry, entryMinutes, volumeBasis, volumeOptions, workoutVolume } from '../../domain/workouts';
import { useVolumeOptions } from '../../hooks/use-volume-options';
import { useAppStore } from '../../store';
import { useUiStore, type ProgressView } from '../../store/ui-store';
import { askRestAlarmPermission } from '../workout/rest-alarm-instance';
import { useNow } from '../../hooks/use-now';
import { Icon } from '../../ui/Icon';
import { GoalsView } from './GoalsView';
import { EntryEditor } from './EntryEditor';
import { ExerciseProgressCard } from './ExerciseProgressCard';
import { PastWorkoutButton } from './PastWorkoutSheet';
import { HistoryCalendar } from './HistoryCalendar';
import { toDateKey, type DateKey } from '../../domain/dates';
import { ActivityButton, ActivityItem } from './ActivitySheet';
import { activitiesByMonth } from '../../domain/activities';
import { CopyTextButton } from './CopyTextButton';
import { ShareImageButton } from './ShareImageButton';
import { RecoveryCard } from './RecoveryCard';
import { LiftBalanceCard } from './LiftBalanceCard';
import { WorkoutMoreActions } from './WorkoutMoreActions';
import { formatNumber, plural, shortDate } from '../../ui/format';
import { ProtocolView } from '../protocol/ProtocolView';
import { ScreenTitle } from '../help/HelpButton';
import { WatchTrendsCard } from '../watch/WatchTrendsCard';

const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const monthTitle = (ym: string) => `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
const LOOK_KEY = 'tp-historico-vista';
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const NO_WORKOUTS: Workout[] = [];

type View = ProgressView;
const VIEW_LABEL: Record<View, string> = { stats: 'Estatísticas', goals: 'Metas', history: 'Histórico', protocol: 'Protocolo' };
const VIEW_TEXT: Record<View, string> = { ...VIEW_LABEL, stats: 'Estatís\u00adticas', history: 'Histó\u00adrico', protocol: 'Proto\u00adcolo' };

/** Estatísticas (N9, M16, M28) e histórico dos treinos. */
export function ProgressScreen() {
  // Ajuda: "Ir até lá" pode pedir uma vista (Protocolo, Metas…) antes de abrir a aba
  const asked = useUiStore(s => s.progressView);
  const [chosen, setView] = useState<View>(() => asked ?? 'stats');
  useEffect(() => {
    if (!asked) return;
    setView(asked);
    useUiStore.setState({ progressView: null });
  }, [asked]);
  // Z1: a aba Protocolo só existe com a seção ligada no Perfil
  const protocol = useAppStore(s => !!s.data?.settings.protocolEnabled);
  const views: View[] = protocol ? ['stats', 'goals', 'history', 'protocol'] : ['stats', 'goals', 'history'];
  const view = views.includes(chosen) ? chosen : 'stats';
  return (
    <>
      <ScreenTitle>Progresso</ScreenTitle>
      <div role="tablist" data-help="progresso-vistas" className={`mt-4 grid gap-1 rounded-xl bg-surface-2 p-1 ${protocol ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {views.map(v => (
          <button key={v} type="button" role="tab" aria-selected={view === v} aria-label={VIEW_LABEL[v]} onClick={() => setView(v)}
            className={`min-h-11 min-w-0 rounded-lg px-0.5 font-semibold leading-tight ${protocol ? 'text-sm' : ''} ${view === v ? 'bg-surface text-ink' : 'text-muted'}`}>
            {/* sem espaço (quatro abas, texto grande ou fonte larga), o nome quebra com hífen ("Estatís-ticas") */}
            {VIEW_TEXT[v]}
          </button>
        ))}
      </div>
      {view === 'stats' ? <Stats /> : view === 'goals' ? <GoalsView /> : view === 'protocol' ? <ProtocolView /> : <History />}
    </>
  );
}

function Stats() {
  const data = useAppStore(s => s.data);
  const now = new Date(useNow(60_000));
  const [layout, setLayout] = useProgressLayout();
  const [organizing, setOrganizing] = useState(false);
  if (!data) return null;
  const s = statsSummary(data, now);
  const w = s.weight30d;
  // T19: tudo o que já foi levantado (carga × repetições das séries de trabalho)
  const opts = volumeOptions(data);
  const lifted = data.workouts.reduce((n, x) => n + workoutVolume(x, opts), 0);
  const cards: Record<ProgressCardId, ReactNode> = {
    calor: (
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="font-bold">Últimos 6 meses</h2>
        <Heatmap />
      </section>
    ),
    volume: <WeeklyVolume />,
    desafios: <ChallengesCard />,
    series: <WeeklySetsCard />,
    exercicio: <ExerciseProgressCard />,
    grupos: <GroupsCard />,
    recuperacao: <RecoveryCard />,
    equilibrio: <LiftBalanceCard />,
    relogio: <WatchTrendsCard />
  };
  const hidden = layout.hidden.length;
  return (
    <div className="mt-4 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Block label="Treinos" value={String(s.totalWorkouts)} />
        <Block label="Este mês" value={String(s.thisMonth)} hint="dias treinados" />
        <Block label="Sequência" value={String(s.streak)} hint={`recorde ${s.longestStreak}`} />
        <Block label="Peso em 30 dias" value={w === null ? '—' : `${w > 0 ? '+' : ''}${formatNumber(w)} kg`} />
        <Block label="Total levantado" wide value={liftedText(lifted)} hint={lifted ? `em ${plural(s.totalWorkouts, 'treino', 'treinos')}, desde o primeiro` : 'some a carga × repetições de todas as séries'} />
      </div>
      {/* X6: a pessoa escolhe os cartões e a ordem */}
      {visibleCards(layout).map(id => <Fragment key={id}>{cards[id]}</Fragment>)}
      <YearReviewLinks />
      <button type="button" onClick={() => setOrganizing(true)}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-line px-4 font-semibold text-muted">
        <Icon name="ajustes" className="size-5" />Organizar esta tela{hidden > 0 ? ` (${plural(hidden, 'cartão escondido', 'cartões escondidos')})` : ''}
      </button>
      <ProgressLayoutSheet open={organizing} layout={layout} onChange={setLayout} onClose={() => setOrganizing(false)} />
    </div>
  );
}

/** Séries por grupo muscular nos últimos 30 dias; tocar abre a Biblioteca no grupo (T8). */
function GroupsCard() {
  const data = useAppStore(s => s.data);
  const now = new Date(useNow(60_000));
  const [libraryGroup, setLibraryGroup] = useState<string | null>(null);
  if (!data) return null;
  const balance = muscleBalance(data, now);
  const untrained = untrainedGroups(data, now);
  const max = balance[0]?.sets ?? 1;
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Séries por grupo (30 dias)</h2>
      {balance.length === 0 ? <p className="mt-2 text-sm text-muted">Sem séries registradas no período.</p> : (
        <ul className="mt-3 space-y-1">
          {balance.map(g => (
            <li key={g.group}>
              <button type="button" onClick={() => setLibraryGroup(g.group)} aria-label={`${g.group}: ${plural(g.sets, 'série', 'séries')}. Ver exercícios`}
                className="grid min-h-11 w-full grid-cols-[8rem_1fr_2.5rem] items-center gap-2 text-left text-sm">
                <span className="font-semibold">{g.group}</span>
                <span className="h-3 rounded-full bg-surface-2"><span className="block h-3 rounded-full bg-primary" style={{ width: `${(g.sets / max) * 100}%` }} /></span>
                <span className="text-right text-muted">{g.sets}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {untrained.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-semibold text-muted">Sem treino no período</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {untrained.map(g => (
              <button key={g} type="button" onClick={() => setLibraryGroup(g)} aria-label={`${g}: sem treino. Ver exercícios`}
                className="h-11 rounded-full border border-dashed border-line px-3 text-sm font-semibold text-muted">{g}</button>
            ))}
          </div>
        </div>
      )}
      <LibrarySheet open={libraryGroup !== null} group={libraryGroup} onClose={() => setLibraryGroup(null)} />
    </section>
  );
}

/** "12,3 t" a partir de uma tonelada, senão em kg. */
const liftedText = (kg: number) => (kg >= 1000 ? `${formatNumber(Math.round(kg / 100) / 10)} t` : `${formatNumber(Math.round(kg))} kg`);

function Block({ label, value, hint, wide = false }: { label: string; value: string; hint?: string; wide?: boolean }) {
  return (
    <div className={`rounded-2xl border border-line bg-surface p-4 ${wide ? 'col-span-2' : ''}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-3xl font-black tracking-tight">{value}</p>
      {hint && <p className="text-xs text-faint">{hint}</p>}
    </div>
  );
}

const HEAT: Record<HeatLevel, string> = { 0: 'bg-surface-2', 1: 'bg-primary/35', 2: 'bg-primary/70', 3: 'bg-primary' };

function Heatmap() {
  const data = useAppStore(s => s.data);
  const now = new Date(useNow(60_000));
  if (!data) return null;
  const grid = heatmap(data, now);
  const trained = grid.flat().filter(c => c.level > 0).length;
  return (
    <>
      <div className="mt-3 flex gap-[3px]" role="img" aria-label={`Mapa de treinos: ${plural(trained, 'dia treinado', 'dias treinados')} nos últimos 6 meses`}>
        {grid.map((week, c) => (
          <div key={c} className="flex flex-1 flex-col gap-[3px]">
            {week.map(cell => <span key={cell.date} title={cell.date} className={`aspect-square rounded-[3px] ${cell.future ? 'opacity-0' : HEAT[cell.level]}`} />)}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-faint">{plural(trained, 'dia treinado', 'dias treinados')}</p>
    </>
  );
}

function History() {
  const workouts = useAppStore(s => s.data?.workouts) ?? NO_WORKOUTS;
  const allActivities = useAppStore(s => s.data?.activities);
  const run = useAppStore(s => s.run);
  const swipe = useAppStore(s => s.data?.settings.swipeSets ?? true);
  const [open, setOpen] = useState<string | null>(null);
  // N15: deslizar para a esquerda apaga na hora, com alguns segundos para desfazer
  const [removed, setRemoved] = useState<{ w: Workout; timer: number } | null>(null);
  const removeWithUndo = (w: Workout) => {
    if (removed) clearTimeout(removed.timer);
    run((d, now) => deleteWorkout(d, w.id, now));
    setRemoved({ w, timer: window.setTimeout(() => setRemoved(null), 6000) });
  };
  const undo = () => {
    if (!removed) return;
    clearTimeout(removed.timer);
    run((d, now) => restoreWorkout(d, removed.w, now));
    setRemoved(null);
  };
  const undoBar = removed && (
    <div role="status" className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center justify-between gap-2 rounded-xl bg-ink px-4 py-1 text-sm text-page shadow-xl">
      <span>Treino de {shortDate(removed.w.date)} apagado.</span>
      <button type="button" onClick={undo} className="h-11 px-2 font-bold">Desfazer</button>
    </div>
  );
  // W10: as atividades entram no mês delas, depois dos treinos (um mês pode ter só atividades)
  const activities = activitiesByMonth({ ...(allActivities ? { activities: allActivities } : {}) });
  const byMonth = new Map(historyByMonth(workouts).map(g => [g.month, g.workouts]));
  const months = [...new Set([...byMonth.keys(), ...activities.keys()])].sort().reverse();
  // Y22: lista por mês ou calendário; a escolha fica guardada
  const [look, setLookState] = useState<'lista' | 'calendario'>(() => (localStorage.getItem(LOOK_KEY) === 'calendario' ? 'calendario' : 'lista'));
  const setLook = (v: 'lista' | 'calendario') => { setLookState(v); try { localStorage.setItem(LOOK_KEY, v); } catch { /* só não lembra */ } };
  const [calMonth, setCalMonth] = useState(() => toDateKey(new Date()).slice(0, 7));
  const [day, setDay] = useState<DateKey | null>(null);
  const activityList = Object.values(allActivities ?? {});
  const item = (w: Workout) => (
    <WorkoutItem key={w.id} w={w} open={open === w.id} onToggle={() => setOpen(open === w.id ? null : w.id)} swipe={swipe}
      onSwipeDelete={() => removeWithUndo(w)}
      onDelete={() => { if (confirm(`Apagar o treino de ${shortDate(w.date)}?`)) run((d, now) => deleteWorkout(d, w.id, now)); }} />
  );
  if (!months.length) {
    return (
      <div className="mt-6 space-y-3">
        <p className="rounded-2xl border border-line bg-surface p-4 text-muted">Nenhum treino registrado ainda. Os treinos concluídos aparecem aqui.</p>
        {undoBar}
        <PastWorkoutButton />
        <ActivityButton />
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-5">
      {undoBar}
      <div className="space-y-2">
        <PastWorkoutButton />
        <ActivityButton />
      </div>
      <div role="group" aria-label="Ver o histórico como" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {(['lista', 'calendario'] as const).map(v => (
          <button key={v} type="button" aria-pressed={look === v} onClick={() => setLook(v)}
            className={`h-11 rounded-lg text-sm font-semibold ${look === v ? 'bg-surface text-ink' : 'text-muted'}`}>
            {v === 'lista' ? 'Lista' : 'Calendário'}
          </button>
        ))}
      </div>
      {look === 'calendario' ? (
        <>
          <HistoryCalendar workouts={workouts} activities={activityList} month={calMonth} onMonth={setCalMonth} selected={day} onSelect={setDay} />
          {day ? (
            <section aria-label={`Treinos de ${shortDate(day)}`} className="space-y-2">
              {workouts.filter(w => w.date === day).map(item)}
              {activityList.some(a => a.date === day) && (
                <ul className="space-y-2">{activityList.filter(a => a.date === day).map(a => <ActivityItem key={a.id} a={a} />)}</ul>
              )}
              {!workouts.some(w => w.date === day) && !activityList.some(a => a.date === day) && <p className="text-center text-sm text-muted">Nenhum treino em {shortDate(day)}.</p>}
              {/* Y27: registrar o treino daquele dia, já com a data */}
              <PastWorkoutButton key={day} date={day} label="+ Registrar treino neste dia" />
            </section>
          ) : <p className="text-center text-sm text-muted">Toque num dia para ver o treino ou registrar um.</p>}
        </>
      ) : months.map(month => {
        const ws = byMonth.get(month) ?? [];
        const acts = activities.get(month) ?? [];
        return (
          <section key={month}>
            <h2 className="text-sm font-bold text-muted">
              {monthTitle(month)} · {plural(ws.length, 'treino', 'treinos')}{acts.length ? ` · ${plural(acts.length, 'atividade', 'atividades')}` : ''}
            </h2>
            {ws.length > 0 && (
              <ul className="mt-2 space-y-2">
                {ws.map(item)}
              </ul>
            )}
            {acts.length > 0 && (
              <ul aria-label={`Atividades de ${monthTitle(month)}`} className="mt-2 space-y-2">
                {acts.map(a => <ActivityItem key={a.id} a={a} />)}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/**
 * V1 e V2 no histórico: cada série com a seta contra o treino anterior (nunca um depois) e as
 * notas das séries. Some quando não há nada a mostrar.
 */
function SetDetails({ w, entry }: { w: Workout; entry: WorkoutEntry }) {
  const workouts = useAppStore(s => s.data?.workouts);
  const compare = useAppStore(s => s.data?.settings.compareSets ?? true);
  if (entry.mode === 'cardio' || !workouts) return null;
  const trends = compare ? setTrends(previousWorkSets(workouts, entry.key, w, entry.mode), entry.sets, entry.mode, isAssisted(entry.name)) : [];
  // W8: o troféu de cada série, como apareceu no treino
  const trophies = trophiesFor(entry.sets.map(s => ({ ...s, done: true })), bestsBefore(workouts, entry.key, { id: w.id, date: w.date, ...(w.startedAt ? { startedAt: w.startedAt } : {}) }), entry.mode).kinds;
  const notes = entry.sets.map((s, i) => ({ i, note: s.note })).filter(n => n.note);
  if (!trends.some(Boolean) && !notes.length && !trophies.some(k => k.length)) return null;
  const unit = entry.mode === 'time' ? 's' : '';
  return (
    <div className="-mt-1 mb-1 text-xs text-muted">
      {(trends.some(Boolean) || trophies.some(k => k.length)) && (
        <p className="flex flex-wrap gap-x-2 gap-y-0.5">
          {entry.sets.map((s, i) => (
            <span key={i} className={s.kind === 'warmup' ? 'text-faint' : ''}>
              {formatNumber(s.weight)}×{s.reps}{unit}
              {trends[i] && <span className={`ml-0.5 font-black ${trends[i] === 'up' ? 'text-success' : trends[i] === 'down' ? 'text-warning' : 'text-faint'}`}>{TREND_ARROW[trends[i]]}</span>}
              {!!trophies[i]?.length && <span role="img" aria-label={`recorde: ${recordLabel(trophies[i]!)}`} className="ml-0.5 inline-flex align-[-2px] text-warning"><Icon name="trofeu" className="size-3.5" /></span>}
            </span>
          ))}
        </p>
      )}
      {notes.map(n => <p key={n.i} className="italic">✎ Série {n.i + 1}: {n.note}</p>)}
    </div>
  );
}

function WorkoutItem({ w, open, onToggle, onDelete, swipe, onSwipeDelete }: { w: Workout; open: boolean; onToggle: () => void; onDelete: () => void; swipe: boolean; onSwipeDelete: () => void }) {
  const [editing, setEditing] = useState<number | null>(null);
  const volume = workoutVolume(w, useVolumeOptions());
  const meta = [plural(w.entries.length, 'exercício', 'exercícios'), w.durationMin ? `${w.durationMin} min` : '', w.heart ? `${w.heart.avg} bpm de média` : '', volume ? `${formatNumber(volume)} kg` : '', w.deload ? 'deload' : '', w.light ? 'mais leve' : ''].filter(Boolean).join(' · ');
  return (
    // N15: deslizar o treino para a esquerda apaga (com Desfazer); aberto, o gesto fica com o conteúdo
    <SwipeRow enabled={swipe && !open} onDelete={onSwipeDelete} outerClassName="rounded-2xl" className="rounded-2xl border border-line bg-surface">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
        <span className="w-10 shrink-0 text-center">
          <span className="block text-xl font-black leading-none">{Number(w.date.slice(8, 10))}</span>
          <span className="text-xs text-muted">{WEEKDAYS[fromDateKey(w.date).getDay()]}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{withoutWeekday(w.dayName ?? '') || 'Treino'}</span>
          <span className="block text-sm text-muted">{meta}</span>
        </span>
        <Icon name={open ? 'subir' : 'descer'} className="size-5 shrink-0 text-faint" />
      </button>
      {open && (
        <div className="border-t border-line px-4 pb-3 pt-2">
          <ul className="space-y-1">
            {w.entries.map((e, i) => (
              <li key={`${e.key}-${i}`}>
                <button type="button" onClick={() => setEditing(i)} aria-label={`Corrigir ${e.name}`}
                  className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm">
                  <span className="min-w-0 truncate">{e.name}</span>
                  <span className="flex shrink-0 items-center gap-2 text-muted">{describeEntry(e)}{entryMinutes(e) ? ` · ${entryMinutes(e)} min` : ''}<Icon name="editar" className="size-4" /></span>
                </button>
                <SetDetails w={w} entry={e} />
              </li>
            ))}
          </ul>
          <WatchHeart w={w} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ReopenButton w={w} />
            <RepeatButton w={w} />
            <ShareImageButton w={w} />
            <ShareImageButton w={w} detailed />
            <CopyTextButton w={w} />
            <WorkoutMoreActions w={w} />
            <button type="button" onClick={onDelete} className="flex h-11 items-center gap-2 rounded-xl px-2 font-semibold text-danger">
              <Icon name="lixo" className="size-5" /> Apagar treino
            </button>
          </div>
          {editing !== null && w.entries[editing] && <EntryEditor workout={w} index={editing} onClose={() => setEditing(null)} />}
        </div>
      )}
    </SwipeRow>
  );
}

/** Os batimentos do relógio, de onde vieram, e a saída para quando são de outra coisa. */
function WatchHeart({ w }: { w: Workout }) {
  const run = useAppStore(s => s.run);
  const watching = useAppStore(s => !!s.data?.settings.watch?.read);
  if (w.heart) return (
    <div className="mt-2 text-sm text-muted">
      <p data-testid="batimentos-do-treino">Relógio: {heartText(w.heart)} (mín. {w.heart.min}, {w.heart.n} medidas{w.heart.origin ? `, de ${originName(w.heart.origin)}` : ''})</p>
      <button type="button" onClick={() => run((d, t) => setHeartOff(d, w.id, true, t))} className="min-h-11 font-semibold text-primary">Não são deste treino</button>
    </div>
  );
  if (!w.heartOff || !watching) return null;
  return (
    <p className="mt-2 text-sm text-muted">Sem os batimentos do relógio, como você pediu.{' '}
      <button type="button" onClick={() => run((d, t) => setHeartOff(d, w.id, false, t))} className="min-h-11 font-semibold text-primary">Voltar a buscar</button>
    </p>
  );
}

/** Repetir hoje (R4): começa um treino com os mesmos exercícios e números. */
function RepeatButton({ w }: { w: Workout }) {
  const running = useAppStore(s => !!s.session);
  const repeat = useAppStore(s => s.repeatWorkout);
  const setTab = useUiStore(s => s.setTab);
  if (running) return <p className="text-sm text-muted">Termine o treino em andamento para repetir este.</p>;
  return (
    <button type="button" onClick={() => { askRestAlarmPermission(); if (repeat(w.id)) setTab('treino'); }}
      className="h-11 rounded-xl bg-primary px-4 font-bold text-white">
      Repetir hoje
    </button>
  );
}

function WeeklyVolume() {
  const data = useAppStore(s => s.data);
  const now = new Date(useNow(60_000));
  if (!data) return null;
  const weeks = weeklyVolume(data, now, 8);
  const current = weeks.at(-1)!;
  const previous = weeks.at(-2)!;
  const max = Math.max(1, ...weeks.map(w => w.volume));
  const change = previous.volume ? Math.round(((current.volume - previous.volume) / previous.volume) * 100) : null;
  const kg = (n: number) => `${n.toLocaleString('pt-BR')} kg`;
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-bold">Volume semanal</h2>
      <p className="mt-1 text-sm text-muted">
        Esta semana: <strong className="text-ink">{kg(current.volume)}</strong> · semana passada: {kg(previous.volume)}
        {change !== null && <span className={change >= 0 ? 'text-success' : 'text-warning'}> ({change > 0 ? '+' : ''}{change}%)</span>}
      </p>
      <div className="mt-3 flex h-24 items-end gap-1.5" role="img"
        aria-label={`Volume das últimas 8 semanas: ${weeks.map(w => kg(w.volume)).join(', ')}`}>
        {/* uma data sim, outra não, até a semana atual: com 12 px, as oito não cabem lado a lado */}
        {weeks.map((w, i) => (
          <div key={w.start} className="flex w-0 flex-1 flex-col items-center gap-1">
            <span className={`w-full rounded-t ${w === current ? 'bg-primary' : 'bg-primary/40'}`} style={{ height: `${Math.max(2, (w.volume / max) * 80)}px` }} />
            <span className="h-4 whitespace-nowrap text-xs text-faint">{i % 2 ? `${w.start.slice(8, 10)}/${w.start.slice(5, 7)}` : ''}</span>
          </div>
        ))}
      </div>
      <p className="mt-1 text-xs text-faint">Semanas de {{ seg: 'segunda a domingo', dom: 'domingo a sábado', sab: 'sábado a sexta' }[data.settings.weekStart ?? 'seg']}; semana sem treino aparece como zero. {volumeBasis(data)}</p>
    </section>
  );
}
