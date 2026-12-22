import { useEffect, useMemo, useState } from 'react';
import { groupOf } from '../../data/exercise-library';
import {
  addSet, restAfterMark, resumeSession, setExerciseLock, setExerciseRest, setSetNote, setSetRest, SET_NOTE_MAX, supersetBlock, toggleSupersetWithNext, addWarmupSet, adjustWeights, removeWarmupSet, completeExercise, isExerciseDone, duplicateSet, insertSet, removeExerciseFromSession, removeSet, setNote, setSetEffort, effortLabel, RPE_VALUES, RIR_VALUES, toggleFailure, toggleTechnique, toggleSet, updateCardio, updateSet,
  type ActiveSession, type SessionExercise, type SessionSet
} from '../../domain/session';
import { bestSet, hasCardioLevel, lastSessionBefore, sessionsOf, suspiciousWeight, workSets } from '../../domain/workouts';
import { useAppStore } from '../../store';
import { Icon } from '../../ui/Icon';
import { LockMark } from '../../ui/LockMark';
import { isAssisted } from '../../domain/assisted';
import { NumberField } from '../../ui/NumberField';
import { ExerciseIllustration, hasIllustration } from '../../ui/ExerciseIllustration';
import { markBigWeightJump, toggleFavorite, updateSettings } from '../../domain/actions';
import { Sheet, SheetAction } from '../../ui/Sheet';
import { RestSheet, restLabel } from '../../ui/RestSheet';
import { LoadStepSheet } from '../../ui/LoadStepSheet';
import { loadStep, stepButtons } from '../../domain/load-step';
import { previousWorkSets, setTrends, TREND_ARROW, trendLabel, type SetTrend } from '../../domain/set-compare';
import { bestsBefore, recordHint, recordLabel, trophiesFor } from '../../domain/set-records';
import { swapInPlan } from '../../domain/plan-swap';
import { finisherPatch, TECHNIQUE_LABEL } from '../../domain/finisher';
import { RepHoldGuide } from './RepHoldGuide';
import { normalizeExerciseName } from '../../domain/text';
import { editPlan, lockPatch, removePlanExercise, repsPatch, setPlanExerciseRest, setsPatch, updateExercise, warmupPatch } from '../../domain/plan-edit';
import type { PlanExercise, SetTechnique } from '../../domain/model';
import { formatClock, formatNumber, relativeDate, shortDate } from '../../ui/format';
import { useRestStore } from './rest-store';
import { startHold } from './HoldTimer';
import { PlateSheet } from './PlateSheet';
import { ExerciseProgressCard } from '../progress/ExerciseProgressCard';
import { SwipeRow } from '../../ui/SwipeRow';
import { useSearchPool } from '../../hooks/use-search-pool';
import { isBarbell } from '../../domain/plates';
import { isBodyweight } from '../../domain/progression';
import { SwapSheet } from './SwapSheet';

const ADJUSTS = [-5, -0.5, 0.5, 5, 10] as const;

interface Props {
  session: ActiveSession;
  index: number;
  /** Modo foco: o cartão não recolhe ao concluir (é o único na tela). */
  alwaysOpen?: boolean;
  /** Modo foco: troca o exercício na tela (superset leva ao parceiro). */
  onGoTo?: (index: number) => void;
}

/** Contexto do exercício (N4): última vez e melhor série, pelo histórico do nome. */
function useExerciseContext(ex: SessionExercise, date: string) {
  const workouts = useAppStore(s => s.data?.workouts);
  return useMemo(() => {
    if (!workouts || ex.mode === 'cardio') return { last: null, best: null };
    const last = lastSessionBefore(workouts, ex.key, date);
    let best: { reps: number; weight: number } | null = null;
    for (const { entry } of sessionsOf(workouts, ex.key)) {
      const b = bestSet(entry);
      if (b && (!best || b.weight > best.weight || (b.weight === best.weight && b.reps > best.reps))) best = b;
    }
    const lastText = last
      ? {
          when: relativeDate(last.workout.date, date),
          date: shortDate(last.workout.date),
          sets: `${workSets(last.entry).map(s => `${formatNumber(s.weight)}×${s.reps}`).join(', ')}${last.entry.aggregated ? ' (registro antigo)' : ''}`
        }
      : null;
    return { last: lastText, best };
  }, [workouts, ex.key, ex.mode, date]);
}

export function ExerciseCard({ session, index, alwaysOpen = false, onGoTo }: Props) {
  const ex = session.exercises[index]!;
  const update = useAppStore(s => s.updateSession);
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  const showIllustrations = data?.settings.showIllustrations ?? true;
  const [menu, setMenu] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(ex.note !== '');
  const [tipOpen, setTipOpen] = useState(false);
  // Y42: guia de segurar cada repetição
  const [holdGuide, setHoldGuide] = useState(false);
  const holdTarget = ex.sets.findIndex(x => !x.done && x.kind === 'work');
  const [platesOpen, setPlatesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [restOpen, setRestOpen] = useState(false);
  const [stepOpen, setStepOpen] = useState(false);
  const [menuSet, setMenuSet] = useState<number | null>(null);
  // T17: descanso só de uma série
  const [restSet, setRestSet] = useState<number | null>(null);
  // V1: a mesma série da última vez (só séries de trabalho, na ordem)
  const compare = data?.settings.compareSets ?? true;
  const prevSets = useMemo(() => (compare && data ? previousWorkSets(data.workouts, ex.key, { date: session.date, id: session.id, startedAt: session.startedAt }) : null),
    [compare, data, ex.key, session.date, session.id, session.startedAt]);
  const assisted = isAssisted(ex.name);
  const trends = setTrends(prevSets, ex.sets, ex.mode, assisted);
  // W8: troféu na série que bate um recorde, e quanto falta na próxima
  const showTrophies = data?.settings.recordTrophies ?? true;
  const showHints = data?.settings.recordHints ?? true;
  const baseBests = useMemo(() => (data && (showTrophies || showHints) ? bestsBefore(data.workouts, ex.key, session) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- de propósito: os recordes de antes do treino não mudam a cada série marcada
    [data, showTrophies, showHints, ex.key, session.id, session.date, session.startedAt]);
  const trophies = trophiesFor(ex.sets, baseBests, ex.mode);
  const nextWork = ex.sets.find(x => x.kind === 'work' && !x.done);
  const hint = showHints && nextWork ? recordHint(nextWork, trophies.after, ex.mode) : null;
  const [justRecord, setJustRecord] = useState<string | null>(null);
  const defaultRest = data?.settings.restSeconds ?? 90;
  // o descanso de uma série sem escolha própria: o de aquecimento (T6) ou o do exercício
  const setFallback = (i: number) => {
    const warmupRest = data?.settings.warmupRest;
    return ex.sets[i]?.kind === 'warmup' && warmupRest !== undefined ? warmupRest : ex.restSeconds ?? defaultRest;
  };
  // o descanso pode ir para o plano quando o exercício é o do plano (não trocado nem acrescentado)
  // M48: exercício de um dia juntado fica ligado ao dia dele
  const slotDay = ex.fromDay ?? session.dayKey;
  const slotPlan = ex.fromPlan ?? session.planId;
  const planSlot = data?.plans[slotPlan]?.days[slotDay]?.exercises.find(p => p.id === ex.slotId);
  const canSavePlan = !!planSlot && !ex.swappedFrom;
  // Y63: de quanto em quanto a carga deste exercício sobe (os botões seguem; Auto = os de sempre)
  const stepPlan = canSavePlan ? planSlot : null;
  const step = data ? loadStep(ex.name, stepPlan, data.settings) : undefined;
  // pergunta "Salvar no plano?" depois de mudar séries, aquecimento ou reps fora da faixa
  const [ask, setAsk] = useState<{ text: string; save: () => void } | null>(null);
  const [removing, setRemoving] = useState(false);
  const savePlan = (patch: Partial<PlanExercise>) => {
    if (planSlot) run((d, now) => editPlan(d, slotPlan, p => updateExercise(p, slotDay, planSlot.id, patch), now));
  };
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  /** Aplica a mudança e, se o exercício é o do plano, pergunta se ela vale para o plano também. */
  const changeSets = (fn: (s: ActiveSession) => ActiveSession, what: 'series' | 'aquecimento') => {
    const next = fn(session).exercises[index];
    update(fn);
    if (!canSavePlan || !planSlot || !next || next.mode === 'cardio') return;
    if (what === 'series') {
      const n = next.sets.filter(x => x.kind === 'work').length;
      const patch = setsPatch(planSlot, n);
      setAsk(patch ? { text: `Salvar ${plural(n, 'série', 'séries')} no plano (hoje o plano tem ${planSlot.sets})?`, save: () => savePlan(patch) } : null);
    } else {
      const n = next.sets.filter(x => x.kind === 'warmup' && !x.auto).length;
      const patch = warmupPatch(planSlot, n);
      setAsk(patch ? { text: n ? `Começar ${ex.name} sempre com ${plural(n, 'série', 'séries')} de aquecimento?` : 'Tirar o aquecimento do plano também?', save: () => savePlan(patch) } : null);
    }
  };
  /** Trocou o exercício do plano no treino: pergunta se a troca vale para o plano também. */
  const askSwapInPlan = (name: string) => {
    if (!planSlot || normalizeExerciseName(name) === normalizeExerciseName(planSlot.name)) { setAsk(null); return; }
    const slot = planSlot;
    setAsk({
      text: `Trocar ${slot.name} por ${name.trim()} no plano também?`,
      save: () => {
        run((d, now) => editPlan(d, slotPlan, p => swapInPlan(p, slotDay, slot.id, name, d), now));
        // agora o exercício é o do plano: as próximas mudanças voltam a perguntar se vão para o plano
        update(s => ({ ...s, exercises: s.exercises.map((e, k) => {
          if (k !== index) return e;
          const { swappedFrom: _from, ...rest } = e;
          return rest;
        }) }));
      }
    });
  };
  /** Y12: marcou drop-set ou rest-pause: pergunta se as últimas séries ficam assim no plano. */
  const changeTechnique = (setIndex: number, t: SetTechnique) => {
    const fn = (s: ActiveSession) => toggleTechnique(s, index, setIndex, t);
    const next = fn(session).exercises[index];
    update(fn);
    if (!canSavePlan || !planSlot || !next || next.mode !== 'reps') return;
    const patch = finisherPatch(planSlot, next.sets);
    if (!patch) return;
    const f = patch.finisher;
    const text = f
      ? `Fazer ${f.sets === 1 ? 'a última série' : `as ${f.sets} últimas séries`} de ${ex.name} sempre em ${TECHNIQUE_LABEL[f.technique]}?`
      : `Tirar o ${TECHNIQUE_LABEL[planSlot.finisher!.technique]} de ${ex.name} do plano também?`;
    // a série de drop-set costuma ser a mais: o número de séries do plano vai junto
    const work = next.sets.filter(x => x.kind === 'work').length;
    setAsk({ text, save: () => savePlan(work !== planSlot.sets ? { ...patch, sets: work } : patch) });
  };
  const commitReps = (setIndex: number) => {
    const set = ex.sets[setIndex];
    if (!canSavePlan || !planSlot || !set || set.kind !== 'work' || ex.mode !== 'reps') return;
    const patch = repsPatch(planSlot, set.reps);
    if (!patch) return;
    const text = patch.repMin !== undefined ? `Salvar a faixa de ${patch.repMin} a ${patch.repMax} repetições no plano?` : `Salvar ${patch.reps} repetições no plano?`;
    setAsk({ text, save: () => savePlan(patch) });
  };
  const topWeight = Math.max(0, ...ex.sets.filter(x => x.kind === 'work').map(x => x.weight));
  const toggleLock = () => {
    const on = !ex.lockWeight;
    update(s => setExerciseLock(s, index, on));
    if (planSlot && canSavePlan) savePlan(lockPatch(on, on ? topWeight : undefined));
  };
  const saveRest = (seconds: number | undefined, toPlan: boolean) => {
    update(s => setExerciseRest(s, index, seconds));
    if (toPlan && planSlot) run((d, now) => editPlan(d, slotPlan, p => setPlanExerciseRest(p, slotDay, planSlot.id, seconds), now));
  };
  const block = supersetBlock(session.exercises, index);
  // S6 + openGym 1.4.1: a busca põe primeiro o que você já fez (e acha nomes digitados à mão)
  const pool = useSearchPool();
  const favorite = pool.favorites.has(ex.key);
  // R2: série apagada fica alguns segundos para desfazer
  const [removed, setRemoved] = useState<{ at: number; set: SessionSet; timer: number } | null>(null);
  const swipe = data?.settings.swipeSets ?? true;
  const effortScale = data?.settings.effortScale;
  const removeWithUndo = (i: number) => {
    const set = ex.sets[i];
    if (!set || ex.sets.length <= 1) return;
    if (removed) clearTimeout(removed.timer);
    changeSets(s => removeSet(s, index, i), set.kind === 'warmup' ? 'aquecimento' : 'series');
    setRemoved({ at: i, set, timer: window.setTimeout(() => setRemoved(null), 5000) });
  };
  const undoRemove = () => {
    if (!removed) return;
    clearTimeout(removed.timer);
    update(s => insertSet(s, index, removed.at, removed.set));
    setRemoved(null);
    setAsk(null);
  };
  // R6: "há 3 dias"; tocar mostra a data
  const [showDate, setShowDate] = useState(false);
  const { last, best } = useExerciseContext(ex, session.date);
  const group = groupOf(ex.name, data?.settings.customExercises);
  const done = isExerciseDone(ex);
  const unit = ex.mode === 'time' ? 'Seg' : ex.perSide ? 'Reps/lado' : 'Reps';

  const [check, setCheck] = useState<{ set: number; weight: number; max: number; suggestion: number | null } | null>(null);

  function toggle(setIndex: number, confirmed = false) {
    const wasDone = ex.sets[setIndex]?.done;
    const weight = ex.sets[setIndex]?.weight ?? 0;
    // carga com um dígito a mais vira recorde falso e achata o gráfico: confere antes
    const suspicious = !wasDone && !confirmed && data ? suspiciousWeight(data.workouts, ex.key, weight) : null;
    if (suspicious) { setCheck({ set: setIndex, weight, ...suspicious }); return; }
    // W3: marcar uma série continua um treino pausado
    if (!wasDone && session.pausedAt) { update(s => resumeSession(s, new Date())); useRestStore.getState().resume(); }
    update(s => toggleSet(s, index, setIndex, new Date()));
    // W8: recorde na hora, com vibração
    if (!wasDone && showTrophies) {
      const marked = ex.sets.map((x, j) => (j === setIndex ? { ...x, done: true } : x));
      const kinds = trophiesFor(marked, baseBests, ex.mode).kinds[setIndex] ?? [];
      if (kinds.length) {
        if (typeof navigator.vibrate === 'function') navigator.vibrate([0, 60, 50, 60, 50, 120]);
        setJustRecord(`Recorde: ${recordLabel(kinds)}!`);
        window.setTimeout(() => setJustRecord(null), 5000);
      }
    }
    const settings = data?.settings;
    if (wasDone) return;
    if (!settings) return;
    // M17: no meio de um superset vai para o parceiro; Y33: com a pausa curta, se o plano tiver
    const { seconds, goTo } = restAfterMark(session, index, setIndex, settings);
    if (settings.restAutoStart && seconds > 0) useRestStore.getState().start(seconds, undefined, index);
    if (goTo !== null) {
      if (onGoTo) onGoTo(goTo);
      else document.getElementById(`exercicio-${goTo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  const close = () => setMenu(false);

  // exercício concluído recolhe para uma linha (o próximo sobe na tela); toque reabre
  const [expanded, setExpanded] = useState(false);
  if (done && !expanded && !alwaysOpen) {
    const summary = ex.mode === 'cardio' && ex.cardio
      ? `${ex.cardio.minutes} min${ex.cardio.km ? ` · ${formatNumber(ex.cardio.km)} km` : ''}`
      : ex.sets.filter(x => x.done).map(x => `${formatNumber(x.weight)}×${x.reps}`).join(', ');
    return (
      <article aria-label={ex.name} className="rounded-2xl border border-success/60 bg-surface">
        <button type="button" onClick={() => setExpanded(true)} aria-expanded={false} aria-label={`${ex.name}, concluído. Abrir`}
          className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success text-white"><Icon name="check" className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 font-bold"><span className="truncate">{ex.name}</span>{ex.lockWeight && <LockMark className="size-4" />}</span>
            <span className="block truncate text-sm text-muted">{summary}</span>
          </span>
          <Icon name="descer" className="size-5 shrink-0 text-faint" />
        </button>
      </article>
    );
  }

  return (
    <article aria-label={ex.name} className={`rounded-2xl border bg-surface p-4 ${done ? 'border-success/60' : 'border-line'}`}>
      {/* O14/N2: o nome ganha a linha; ações secundárias ficam no menu ⋯ */}
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold leading-snug">
            <span className="mr-2 text-faint">{index + 1}</span>{ex.name}
            {/* cadeado ao lado do nome: dá para ver de longe que a carga não sobe sozinha */}
            {ex.lockWeight && <> <LockMark className="size-4" /></>}
          </h3>
          {ex.swappedFrom && <p className="text-sm text-muted">no lugar de {ex.swappedFrom}</p>}
        </div>
        <button type="button" onClick={() => setMenu(true)} aria-label={`Opções de ${ex.name}`}
          className="-mr-2 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface-2">
          <Icon name="opcoes" className="size-7" />
        </button>
      </header>
      <div className="mt-2 flex gap-3">
        {showIllustrations && <ExerciseIllustration name={ex.name} size={data?.settings.illustrationSize ?? 'medium'} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {group && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">{group}</span>}
            {ex.optional && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">Opcional</span>}
            {favorite && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-warning">★ Favorito</span>}
            {!!ex.stack?.length && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">{ex.owned === 'halteres' ? 'Seus halteres' : 'Pilha da máquina'}</span>}
            {/* Y40: a primeira é a principal; as outras, mais leves */}
            {ex.sets.some(x => x.backoff) && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">Principal + back-off</span>}
            {/* Y42: segurar cada repetição, com o guia que conta */}
            {ex.repHold && ex.mode === 'reps' && (
              <button type="button" onClick={() => setHoldGuide(true)} aria-label={`Guia: segurar ${ex.repHold} s em cada repetição de ${ex.name}`}
                className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-info"><Icon name="relogio" className="size-3.5" />Segurar {ex.repHold} s · guia</button>
            )}
            {/* T11: a carga é a ajuda; menos é mais forte */}
            {assisted && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">Assistido: menos ajuda = mais forte</span>}
            {ex.lockWeight && <span className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-info"><Icon name="cadeado" className="size-3.5" />Carga travada</span>}
            {block && (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-info">
                Superset {index - block.start + 1}/{block.end - block.start + 1} · com {session.exercises.slice(block.start, block.end + 1).filter((_, i) => i + block.start !== index).map(e => e.name).join(', ')}
              </span>
            )}
            {best && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">Melhor: {formatNumber(best.weight)} kg × {best.reps}</span>}
            {ex.mode !== 'cardio' && (
              <button type="button" onClick={() => setRestOpen(true)} aria-label={`Descanso de ${ex.name}: ${restLabel(ex.restSeconds, defaultRest)}. Mudar`}
                className="flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-muted">
                <Icon name="relogio" className="size-3.5" />{ex.restSeconds === undefined ? formatClock(defaultRest) : restLabel(ex.restSeconds, defaultRest)}
              </button>
            )}
          </div>
          {last && (
            <button type="button" onClick={() => setShowDate(v => !v)} title={last.date} aria-label={`Última vez em ${last.date}: ${last.sets}`}
              className="mt-1.5 block text-left text-sm text-muted">
              Última vez, {showDate ? `em ${last.date}` : last.when}: {last.sets}
            </button>
          )}
          {ex.progression && (
            <p className={`mt-1 text-sm font-semibold ${ex.progression.kind === 'up' ? 'text-success' : ex.progression.kind === 'deload' ? 'text-warning' : 'text-muted'}`}>
              {ex.progression.reason}
            </p>
          )}
          {/* Y34: a série do plano até a falha: as repetições são as que saírem */}
          {ex.sets.some(x => x.amrap && !x.done) && (
            <p className="mt-1 text-sm font-semibold text-danger">{failureNotice(ex.sets)}</p>
          )}
          {justRecord ? (
            <p role="status" className="mt-1 flex items-start gap-1 text-sm font-bold text-warning"><Icon name="trofeu" className="mt-0.5 size-4 shrink-0" />{justRecord}</p>
          ) : hint && (
            <p className="mt-1 flex items-start gap-1 text-sm text-muted"><Icon name="trofeu" className="mt-0.5 size-4 shrink-0 text-warning" /><span data-testid="dica-recorde">{hint}</span></p>
          )}
        </div>
      </div>

      {ex.mode === 'cardio' && ex.cardio ? (
        <div className={`mt-3 grid ${hasCardioLevel(ex.name) ? 'grid-cols-[1fr_1fr_1fr_auto]' : 'grid-cols-[1fr_1fr_auto]'} items-end gap-2`}>
          <label className="text-xs font-semibold text-muted">Minutos
            <NumberField label="Minutos" value={ex.cardio.minutes} onChange={v => update(s => updateCardio(s, index, { minutes: v }))} className="mt-1" />
          </label>
          <label className="text-xs font-semibold text-muted">Km
            <NumberField label="Quilômetros" decimal value={ex.cardio.km} onChange={v => update(s => updateCardio(s, index, { km: v }))} className="mt-1" />
          </label>
          {/* W19: bicicleta, remo, elíptico: o nível de resistência */}
          {hasCardioLevel(ex.name) && (
            <label className="text-xs font-semibold text-muted">Nível
              <NumberField label="Nível de resistência" value={ex.cardio.level ?? 0} onChange={v => update(s => updateCardio(s, index, { level: v }))} className="mt-1" />
            </label>
          )}
          <DoneButton done={ex.cardio.done} label={`Cardio de ${ex.name} feito`} onClick={() => update(s => updateCardio(s, index, { done: !ex.cardio!.done }))} />
        </div>
      ) : (
        <div className="mt-3">
          {/* N1: cabeçalho de colunas, carga antes das repetições */}
          <div className="grid grid-cols-[2rem_1fr_1fr_2.75rem] gap-2 px-0.5 text-xs font-semibold text-faint">
            <span>Série</span><span className="text-center">{assisted ? 'Ajuda (kg)' : 'Carga (kg)'}</span><span className="text-center">{unit}</span><span className="sr-only">Feita</span>
          </div>
          <ol className="mt-1 space-y-2">
            {ex.sets.map((set, i) => {
              const trend = set.done ? trends[i] : null;
              const prev = trend ? prevSets?.[ex.sets.slice(0, i).filter(s => s.kind === 'work').length] : undefined;
              return (
                <SwipeRow key={i} enabled={swipe} onCopy={() => changeSets(s => duplicateSet(s, index, i), set.kind === 'warmup' ? 'aquecimento' : 'series')}
                  {...(ex.sets.length > 1 ? { onDelete: () => removeWithUndo(i) } : {})}
                  className={`grid grid-cols-[2rem_1fr_1fr_2.75rem] items-center gap-x-2 gap-y-0.5 rounded-xl ${set.done ? 'bg-success/10' : ''}`}>
                  {/* V2: o número abre o menu da série (até a falha e nota); V1: a seta contra a última vez */}
                  <div className="relative">
                    <button type="button" onClick={() => setMenuSet(i)} title={set.kind === 'warmup' ? 'Aquecimento' : undefined}
                      aria-label={`Série ${i + 1}${set.kind === 'warmup' ? ' (aquecimento)' : ''}: opções${set.technique ? `, ${TECHNIQUE_NAME[set.technique]}` : ''}${set.backoff ? ', back-off' : ''}${set.failure ? ', até a falha' : ''}${set.rpe && effortScale ? `, ${effortLabel(set.rpe, effortScale)}` : ''}${set.note ? ', com nota' : ''}`}
                      className={`flex h-11 w-full items-center justify-center rounded-lg text-base font-bold ${
                        set.kind === 'warmup' ? 'text-warning' : set.technique ? 'bg-primary/15 text-sm text-info' : set.failure ? 'bg-danger/15 text-danger' : 'text-muted'}`}>
                      <span className="flex flex-col items-center leading-none">
                        {set.kind === 'warmup' ? 'A' : set.technique ? TECHNIQUE_MARK[set.technique] : set.failure ? 'F' : i + 1 - ex.sets.slice(0, i).filter(s => s.kind === 'warmup').length}
                        {/* M22: o esforço anotado, embaixo do número */}
                        {set.rpe && effortScale && (
                          <span aria-hidden="true" className="mt-0.5 text-[0.65rem] font-bold text-info">
                            {effortScale === 'rpe' ? `@${String(set.rpe).replace('.', ',')}` : effortLabel(set.rpe, 'rir').replace('RIR ', 'R')}
                          </span>
                        )}
                      </span>
                    </button>
                    {trend && prev && (
                      <span role="img" aria-label={`Série ${i + 1}: ${trendLabel(trend, prev, ex.mode)}`}
                        className={`pointer-events-none absolute -right-1.5 -top-0.5 text-sm font-black leading-none ${TREND_TONE[trend]}`}>{TREND_ARROW[trend]}</span>
                    )}
                    {showTrophies && !!trophies.kinds[i]?.length && (
                      <span role="img" aria-label={`Série ${i + 1}: recorde (${recordLabel(trophies.kinds[i]!)})`}
                        className="pointer-events-none absolute -bottom-0.5 -right-1.5 text-warning"><Icon name="trofeu" className="size-4" /></span>
                    )}
                  </div>
                  <NumberField label={`Carga da série ${i + 1}`} decimal value={set.weight} onChange={v => update(s => updateSet(s, index, i, { weight: v }))} />
                  <NumberField label={`${unit} da série ${i + 1}`} value={set.reps} onChange={v => update(s => updateSet(s, index, i, { reps: v }))} onCommit={() => commitReps(i)} />
                  <DoneButton done={set.done} label={`Série ${i + 1} feita`} onClick={() => toggle(i)} />
                  {set.note && (
                    <button type="button" onClick={() => setMenuSet(i)} aria-label={`Nota da série ${i + 1}: ${set.note}. Mudar`}
                      className="col-span-4 -mt-1 truncate px-1 pb-1 text-left text-sm italic text-muted">✎ {set.note}</button>
                  )}
                </SwipeRow>
              );
            })}
          </ol>
          {removed && (
            <div role="status" className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-1 text-sm">
              <span>Série apagada.</span>
              <button type="button" onClick={undoRemove} className="h-10 px-2 font-bold text-info">Desfazer</button>
            </div>
          )}
          {ask && (
            <div role="group" aria-label="Salvar no plano" className="mt-2 rounded-xl border border-primary/50 bg-primary/5 p-3 text-sm">
              <p className="font-semibold">{ask.text}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => { ask.save(); setAsk(null); }} className="h-10 flex-1 rounded-lg bg-primary font-bold text-white">Salvar no plano</button>
                <button type="button" onClick={() => setAsk(null)} className="h-10 flex-1 rounded-lg bg-surface-2 font-semibold">Só hoje</button>
              </div>
            </div>
          )}
          {/* T6: exercício por lado com descanso entre os lados: um toque começa a contagem curta */}
          {/* V17: prancha e isometrias com cronômetro (3, 2, 1) */}
          {ex.mode === 'time' && (() => {
            const next = ex.sets.findIndex(x => !x.done);
            if (next < 0) return null;
            return (
              <button type="button" onClick={() => startHold(session, index, next)}
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary/10 text-sm font-bold text-primary">
                <Icon name="continuar" className="size-4" />Começar a série {next + 1} ({ex.sets[next]!.reps} s)
              </button>
            );
          })()}
          {ex.perSide && !!ex.sideRestSeconds && ex.sets.some(set => !set.done) && (
            <button type="button" onClick={() => useRestStore.getState().start(ex.sideRestSeconds!)}
              className="mt-2 h-10 w-full rounded-lg bg-surface-2 text-sm font-semibold text-muted">
              Trocar de lado · descanso de {formatClock(ex.sideRestSeconds)}
            </button>
          )}
          {/* T5: peso do corpo sem carga não tem o que ajustar */}
          {(data?.settings.weightButtons ?? true) && ex.sets.some(set => !set.done) && !(isBodyweight(ex.name) && ex.sets.every(set => set.weight === 0)) && (
            <div className="mt-2 flex items-center gap-1" role="group" aria-label={`Ajustar a carga das séries não feitas de ${ex.name}`}>
              <span className="mr-1 flex items-center gap-1 text-xs font-semibold text-faint">{assisted ? 'Ajuda' : 'Carga'}{ex.lockWeight && <LockMark />}</span>
              {/* T23: com a pilha da máquina, um pino para baixo ou para cima */}
              {ex.stack?.length ? ([-1, 1] as const).map(d => (
                <button key={d} type="button" onClick={() => update(s => adjustWeights(s, index, d))}
                  aria-label={ex.owned === 'halteres' ? (d > 0 ? 'O próximo halter' : 'O halter anterior') : d > 0 ? 'Um pino a mais' : 'Um pino a menos'}
                  className="h-10 flex-1 rounded-lg bg-surface-2 text-sm font-bold text-muted active:bg-line">
                  {/* Y48: com os halteres da pessoa, de halter em halter */}
                  {ex.owned === 'halteres' ? (d > 0 ? 'Halter mais pesado' : 'Halter mais leve') : d > 0 ? '+1 pino' : '−1 pino'}
                </button>
              )) : (step ? stepButtons(step) : ADJUSTS).map(d => (
                <button key={d} type="button" onClick={() => { update(s => adjustWeights(s, index, d)); if (d >= 10) run(markBigWeightJump); }}
                  className="h-10 flex-1 rounded-lg bg-surface-2 text-sm font-bold text-muted active:bg-line">
                  {d > 0 ? '+' : '−'}{formatNumber(Math.abs(d))}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {noteOpen && (
        <textarea aria-label={`Observação de ${ex.name}`} value={ex.note} maxLength={500} rows={2}
          onChange={e => { const v = e.currentTarget.value; update(s => setNote(s, index, v)); }}
          placeholder="Ex.: falha na última, boa execução…"
          className="mt-3 w-full rounded-xl border border-line bg-page p-3 text-base text-ink placeholder:text-faint focus:border-primary focus:outline-none" />
      )}
      {tipOpen && ex.tip && <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm text-info">{ex.tip}</p>}

      <SetMenu open={menuSet !== null} exName={ex.name} index={menuSet ?? 0} set={menuSet !== null ? ex.sets[menuSet] : undefined}
        prev={menuSet !== null && ex.sets[menuSet]?.kind === 'work' ? prevSets?.[ex.sets.slice(0, menuSet).filter(s => s.kind === 'work').length] : undefined}
        unit={unit} onClose={() => setMenuSet(null)}
        onFailure={() => { if (menuSet !== null) update(s => toggleFailure(s, index, menuSet)); }}
        canTechnique={menuSet !== null && menuSet > 0 && ex.sets[menuSet - 1]?.kind === 'work'}
        effortScale={effortScale}
        onEffort={rpe => { if (menuSet !== null) update(s => setSetEffort(s, index, menuSet, rpe)); }}
        onTechnique={t => { if (menuSet !== null) changeTechnique(menuSet, t); }}
        onNote={note => { if (menuSet !== null) update(s => setSetNote(s, index, menuSet, note)); }}
        restText={menuSet !== null && ex.mode !== 'cardio' ? restLabel(ex.sets[menuSet]?.rest, setFallback(menuSet)) : null}
        onRest={() => setRestSet(menuSet)} />
      {ex.repHold && ex.mode === 'reps' && holdTarget >= 0 && (
        <RepHoldGuide open={holdGuide} name={ex.name} set={holdTarget + 1 - ex.sets.slice(0, holdTarget).filter(x => x.kind === 'warmup').length}
          reps={ex.sets[holdTarget]!.reps} hold={ex.repHold} onClose={() => setHoldGuide(false)} onDone={() => toggle(holdTarget)} />
      )}
      <RestSheet open={restSet !== null} scope="set" title={`série ${(restSet ?? 0) + 1}`} seconds={restSet !== null ? ex.sets[restSet]?.rest : undefined}
        fallback={setFallback(restSet ?? 0)} onClose={() => setRestSet(null)}
        onSave={seconds => { if (restSet !== null) update(s => setSetRest(s, index, restSet, seconds)); }} />
      <Sheet title={`Tirar ${ex.name}`} open={removing} onClose={() => setRemoving(false)}>
        <p className="px-1 pb-2 text-sm text-muted">Só do treino de hoje, ou do plano também (os próximos treinos não terão {ex.name})?</p>
        <SheetAction onClick={() => { setRemoving(false); update(s => removeExerciseFromSession(s, index)); }}><Icon name="lixo" />Só do treino de hoje</SheetAction>
        <SheetAction tone="danger" onClick={() => {
          setRemoving(false);
          const slot = planSlot;
          update(s => removeExerciseFromSession(s, index));
          if (slot) run((d, now) => editPlan(d, slotPlan, p => removePlanExercise(p, slotDay, slot.id), now));
        }}><Icon name="lixo" />Do treino e do plano</SheetAction>
      </Sheet>
      <LoadStepSheet open={stepOpen} onClose={() => setStepOpen(false)} name={ex.name} plan={stepPlan} />
      <RestSheet open={restOpen} title={ex.name} seconds={ex.restSeconds} fallback={defaultRest} toPlan={canSavePlan}
        onClose={() => setRestOpen(false)} onSave={saveRest} />
      <Sheet title={ex.name} open={menu} onClose={close}>
        {ex.mode !== 'cardio' && <>
          <SheetAction onClick={() => { update(s => completeExercise(s, index, !done, new Date())); close(); }}>
            <Icon name="check" />{done ? 'Desmarcar todas as séries' : 'Marcar todas as séries'}
          </SheetAction>
          <SheetAction onClick={() => { changeSets(s => addSet(s, index), 'series'); close(); }}><Icon name="mais" />Adicionar série</SheetAction>
          <SheetAction onClick={() => { changeSets(s => addWarmupSet(s, index), 'aquecimento'); close(); }}><Icon name="mais" />Adicionar série de aquecimento</SheetAction>
          {ex.sets.some(x => x.kind === 'warmup') && (
            <SheetAction onClick={() => { changeSets(s => removeWarmupSet(s, index), 'aquecimento'); close(); }}><Icon name="menos" />Remover aquecimento</SheetAction>
          )}
          {ex.sets.length > 1 && (
            <SheetAction onClick={() => { changeSets(s => removeSet(s, index, ex.sets.length - 1), ex.sets[ex.sets.length - 1]?.kind === 'warmup' ? 'aquecimento' : 'series'); close(); }}><Icon name="menos" />Remover última série</SheetAction>
          )}
          {/* X8: a trava vive no plano; no treino livre e no exercício trocado não teria efeito */}
          {(canSavePlan || ex.lockWeight) && (
            <SheetAction onClick={() => { toggleLock(); close(); }}>
              <Icon name="cadeado" />{ex.lockWeight ? 'Destravar a carga' : `Travar a carga${topWeight ? ` em ${formatNumber(topWeight)} kg` : ''}`}
            </SheetAction>
          )}
        </>}
        {ex.mode !== 'cardio' && (
          <SheetAction onClick={() => { close(); setStepOpen(true); }}><Icon name="mais" />Carga sobe de quanto em quanto: {step ? `${formatNumber(step)} kg` : 'Auto'}</SheetAction>
        )}
        {ex.mode === 'reps' && isBarbell(ex.name) && (
          <SheetAction onClick={() => { close(); setPlatesOpen(true); }}><Icon name="treino" />Anilhas na barra</SheetAction>
        )}
        {ex.mode !== 'cardio' && (
          <SheetAction onClick={() => { close(); setRestOpen(true); }}><Icon name="relogio" />Descanso deste exercício: {restLabel(ex.restSeconds, defaultRest)}</SheetAction>
        )}
        <SheetAction onClick={() => { close(); setSwapOpen(true); }}><Icon name="trocar" />Trocar exercício</SheetAction>
        {/* M26: favoritos aparecem primeiro na troca e nas buscas */}
        <SheetAction onClick={() => { close(); run((d, now) => toggleFavorite(d, ex.name, now)); }}>
          <Icon name="trofeu" />{favorite ? 'Tirar dos favoritos' : 'Favoritar'}
        </SheetAction>
        {/* M17: superset na hora, só neste treino */}
        {index < session.exercises.length - 1 && (
          <SheetAction onClick={() => { close(); update(s => ({ ...s, exercises: toggleSupersetWithNext(s.exercises, index, () => `ss-${Date.now()}`) })); }}>
            <Icon name="treino" />{ex.superset && ex.superset === session.exercises[index + 1]?.superset ? 'Separar do próximo (superset)' : 'Juntar com o próximo em superset'}
          </SheetAction>
        )}
        {/* M20: evolução e últimas sessões sem sair do treino */}
        {ex.mode !== 'cardio' && (
          <SheetAction onClick={() => { close(); setHistoryOpen(true); }}><Icon name="progresso" />Histórico do exercício</SheetAction>
        )}
        {/* V12: busca a execução no YouTube (app ou navegador); nada sai do app antes do toque */}
        <a href={youtubeSearch(ex.name)} target="_blank" rel="noreferrer" onClick={close}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-ink active:bg-surface-2">
          <Icon name="treino" />Ver a execução no YouTube
        </a>
        {/* M18: tirar do treino de hoje (o plano continua igual) */}
        {session.exercises.length > 1 && (
          <SheetAction tone="danger" onClick={() => {
            if (ex.sets.some(x => x.done) && !confirm(`Tirar ${ex.name} do treino? As séries marcadas dele não serão salvas.`)) return;
            close();
            // exercício do plano: pergunta se sai do plano também
            if (canSavePlan) setRemoving(true);
            else update(s => removeExerciseFromSession(s, index));
          }}><Icon name="lixo" />Tirar do treino</SheetAction>
        )}
        <SheetAction onClick={() => { setNoteOpen(o => !o); close(); }}><Icon name="nota" />{noteOpen ? 'Esconder observação' : 'Observação'}</SheetAction>
        {hasIllustration(ex.name) && (
          <SheetAction onClick={() => { run((d, now) => updateSettings(d, { showIllustrations: !showIllustrations }, now)); close(); }}>
            <Icon name="treino" />{showIllustrations ? 'Esconder ilustrações' : 'Mostrar ilustrações'}
          </SheetAction>
        )}
        {ex.tip && <SheetAction onClick={() => { setTipOpen(o => !o); close(); }}><Icon name="dica" />{tipOpen ? 'Esconder dica' : 'Ver dica'}</SheetAction>}
      </Sheet>

      {platesOpen && (
        <PlateSheet open onClose={() => setPlatesOpen(false)} exercise={ex.name}
          weight={(ex.sets.find(x => !x.done && x.kind === 'work') ?? ex.sets.find(x => x.kind === 'work') ?? ex.sets[0])?.weight ?? 0} />
      )}

      <Sheet title={`Histórico: ${ex.name}`} open={historyOpen} onClose={() => setHistoryOpen(false)}>
        {historyOpen && <LastSessions exerciseKey={ex.key} date={session.date} />}
        {historyOpen && <ExerciseProgressCard initialKey={ex.key} />}
      </Sheet>

      <SwapSheet session={session} index={index} open={swapOpen} onClose={() => setSwapOpen(false)} onSwapped={askSwapInPlan} />

      <Sheet title="Conferir a carga" open={check !== null} onClose={() => setCheck(null)}>
        {check && (
          <>
            <p className="text-muted">
              Você digitou <strong className="text-ink">{formatNumber(check.weight)} kg</strong>
              {check.max > 0 ? <>, bem acima do seu melhor registro neste exercício ({formatNumber(check.max)} kg).</> : '.'}
              {' '}Um valor errado vira recorde e achata o gráfico de evolução.
            </p>
            <div className="mt-4 space-y-2">
              {check.suggestion !== null && (
                <button type="button" className="h-12 w-full rounded-xl bg-primary font-bold text-white" onClick={() => {
                  update(s => updateSet(s, index, check.set, { weight: check.suggestion! }));
                  setCheck(null);
                  toggle(check.set, true);
                }}>Corrigir para {formatNumber(check.suggestion)} kg</button>
              )}
              <button type="button" className="h-12 w-full rounded-xl bg-surface-2 font-bold" onClick={() => { setCheck(null); toggle(check.set, true); }}>
                Está correto
              </button>
              <button type="button" className="h-11 w-full font-semibold text-muted" onClick={() => setCheck(null)}>Voltar e corrigir</button>
            </div>
          </>
        )}
      </Sheet>
    </article>
  );
}

function DoneButton({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={done}
      className={`flex size-11 items-center justify-center rounded-xl border-2 transition-colors ${
        done ? 'border-success bg-success text-white' : 'border-line bg-page text-faint'}`}>
      <Icon name="check" />
    </button>
  );
}

/** M20: as últimas sessões do exercício, da mais recente para a mais antiga. */
function LastSessions({ exerciseKey, date }: { exerciseKey: string; date: string }) {
  const workouts = useAppStore(s => s.data?.workouts);
  const sessions = useMemo(
    () => (workouts ? sessionsOf(workouts, exerciseKey).filter(x => x.workout.date < date).slice(-5).reverse() : []),
    [workouts, exerciseKey, date]
  );
  if (!sessions.length) return <p className="px-1 pb-3 text-sm text-muted">Primeira vez neste exercício.</p>;
  return (
    <ul className="mb-3 divide-y divide-line rounded-xl bg-surface-2 px-3">
      {sessions.map(({ workout, entry }) => (
        <li key={workout.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="text-muted">{relativeDate(workout.date, date)}</span>
          <span className="text-right tabular-nums">{workSets(entry).map(s => `${formatNumber(s.weight)}×${s.reps}`).join(', ')}</span>
        </li>
      ))}
    </ul>
  );
}

const TREND_TONE: Record<SetTrend, string> = { up: 'text-success', same: 'text-faint', down: 'text-warning' };

/**
 * V2: menu da série, aberto pelo número: até a falha (S5, só nas de trabalho) e uma nota curta, com a
 * mesma série da última vez para lembrar.
 */
/** M49: marca da série e o nome. */
const TECHNIQUE_MARK: Record<SetTechnique, string> = { drop: 'D', restpause: 'RP' };

/** Y34/Y41: o aviso das séries do plano até a falha (só a última, ou mais de uma). */
function failureNotice(sets: readonly SessionSet[]): string {
  const plain = sets.filter(x => x.kind === 'work' && !x.technique);
  const marked = plain.filter(x => x.amrap);
  if (marked.length === 1 && plain[plain.length - 1] === marked[0]) return 'Última série até a falha: anote quantas repetições saíram.';
  if (marked.length === plain.length) return 'Todas as séries até a falha: anote quantas repetições saíram em cada uma.';
  return `As séries marcadas com F (${marked.length}) vão até a falha: anote quantas repetições saíram.`;
}
const TECHNIQUE_NAME: Record<SetTechnique, string> = { drop: 'drop-set', restpause: 'rest-pause' };
const TECHNIQUE_HINT: Record<SetTechnique, string> = { drop: 'carga menor logo depois da anterior, sem descanso', restpause: 'a mesma carga depois de 15 s' };

function SetMenu({ open, exName, index, set, prev, unit, restText, onClose, onFailure, onNote, onRest, canTechnique, onTechnique, effortScale, onEffort }: {
  open: boolean; exName: string; index: number; set: SessionSet | undefined; prev: { reps: number; weight: number } | undefined; unit: string;
  /** T17: o descanso depois desta série, para o botão (null = sem descanso aqui, como no cardio). */
  restText: string | null;
  onClose: () => void; onFailure: () => void; onNote: (note: string) => void; onRest: () => void;
  /** M49: drop-set e rest-pause só depois de uma série de trabalho. */
  canTechnique: boolean; onTechnique: (t: SetTechnique) => void;
  /** M22: escala do esforço (ausente = não anotar). */
  effortScale: 'rir' | 'rpe' | undefined; onEffort: (rpe: number | null) => void;
}) {
  const [note, setNote] = useState('');
  useEffect(() => { if (open) setNote(set?.note ?? ''); }, [open, set?.note]);
  if (!set) return null;
  const work = set.kind === 'work';
  return (
    <Sheet title={`${exName} · série ${index + 1}${work ? '' : ' (aquecimento)'}`} open={open} onClose={onClose}>
      <div className="space-y-3 px-1 pb-3">
        {prev && <p className="text-sm text-muted">Última vez: {formatNumber(prev.weight)} kg × {prev.reps} {unit === 'Seg' ? 's' : 'reps'}</p>}
        {work && (
          <button type="button" onClick={() => { onFailure(); onClose(); }} aria-pressed={!!set.failure}
            className={`flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold ${set.failure ? 'bg-danger/15 text-danger' : 'bg-surface-2'}`}>
            <span className="flex size-7 items-center justify-center rounded-md bg-danger/15 text-sm font-black text-danger">F</span>
            {set.failure ? 'Desmarcar "até a falha"' : 'Marcar como até a falha'}
          </button>
        )}
        {work && effortScale && (
          <div>
            <p className="text-sm font-semibold text-muted">{effortScale === 'rir' ? 'Repetições na reserva (RIR): quantas ainda daria' : 'Esforço (RPE): 10 = não daria mais nenhuma'}</p>
            <div role="group" aria-label={`Esforço da série ${index + 1}`} className="mt-1 flex flex-wrap gap-1.5">
              {(effortScale === 'rir' ? RIR_VALUES.map(r => 10 - Math.min(r, 4)) : RPE_VALUES).map(rpe => (
                <button key={rpe} type="button" aria-pressed={set.rpe === rpe} onClick={() => onEffort(set.rpe === rpe ? null : rpe)}
                  className={`h-11 min-w-11 rounded-xl px-2 font-bold tabular-nums ${set.rpe === rpe ? 'bg-primary text-white' : 'bg-surface-2 text-muted'}`}>
                  {effortScale === 'rir' ? effortLabel(rpe, 'rir').replace('RIR ', '') : String(rpe).replace('.', ',')}
                </button>
              ))}
            </div>
          </div>
        )}
        {work && canTechnique && (['drop', 'restpause'] as const).map(t => (
          <button key={t} type="button" onClick={() => { onTechnique(t); onClose(); }} aria-pressed={set.technique === t}
            className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold ${set.technique === t ? 'bg-primary/15 text-info' : 'bg-surface-2'}`}>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-xs font-black text-info">{TECHNIQUE_MARK[t]}</span>
            <span className="min-w-0 flex-1">{set.technique === t ? `Desmarcar ${TECHNIQUE_NAME[t]}` : `Marcar como ${TECHNIQUE_NAME[t]}`}
              <span className="block text-sm font-normal text-muted">{TECHNIQUE_HINT[t]}; fora dos recordes e da progressão</span></span>
          </button>
        ))}
        {restText !== null && (
          <button type="button" onClick={() => { onClose(); onRest(); }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface-2 px-3 text-left font-semibold">
            <Icon name="relogio" className="size-6 text-muted" />
            <span className="min-w-0 flex-1">Descanso depois desta série<span className="block text-sm font-normal text-muted">{set.rest !== undefined ? `${restText}, só neste treino` : restText}</span></span>
          </button>
        )}
        <label className="block text-sm font-semibold text-muted">Nota da série
          <input value={note} maxLength={SET_NOTE_MAX} onChange={e => setNote(e.target.value)} placeholder="Ex.: pegada escorregou, senti o ombro"
            className="mt-1 h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink" />
        </label>
        <div className="flex gap-2">
          {set.note && (
            <button type="button" onClick={() => { onNote(''); onClose(); }} className="h-12 flex-1 rounded-xl bg-surface-2 font-semibold">Apagar nota</button>
          )}
          <button type="button" disabled={note.trim() === (set.note ?? '')} onClick={() => { onNote(note); onClose(); }}
            className="h-12 flex-1 rounded-xl bg-primary font-bold text-white disabled:opacity-50">Salvar nota</button>
        </div>
      </div>
    </Sheet>
  );
}

/** V12: busca no YouTube pelo nome do exercício + "execução". */
export const youtubeSearch = (name: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} execução`)}`;

