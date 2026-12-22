import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DAY_KEYS } from '../../domain/ai-plan';
import { activeMs, isExerciseDone, joinDay, joinKey, nextOpenExercise, pauseSession, resumeSession, sessionProgress, sessionToWorkout, type ActiveSession } from '../../domain/session';
import { LeftoversNotice, WorkoutPreview } from './WorkoutExtras';
import { HoldBar, nextHoldSet, startHold } from './HoldTimer';
import { workoutVolume } from '../../domain/workouts';
import { useVolumeOptions } from '../../hooks/use-volume-options';
import { updateMeta, updateSettings } from '../../domain/actions';
import { Icon } from '../../ui/Icon';
import { SwipeNav } from '../../ui/SwipeNav';
import { useNow } from '../../hooks/use-now';
import { useWakeLock } from '../../hooks/use-wake-lock';
import { IDLE_SCREEN_MS, useIdle } from '../../hooks/use-idle';
import { useAppStore } from '../../store';
import { Sheet } from '../../ui/Sheet';
import { dayTitle, formatClock, formatNumber, plural, shortDate } from '../../ui/format';
import { rotationTitle } from '../../domain/rotation';
import { ExerciseCard } from './ExerciseCard';
import { useRestStore } from './rest-store';
import { useWorkoutUi } from './workout-ui';
import { WorkoutSettingsFields } from '../profile/SettingsSection';
import { AddToWorkoutSheet } from './AddToWorkoutSheet';
import { WeighInNotice } from './WeighInNotice';
import { DailyFormNotice } from './DailyFormNotice';
import { WatchNotice } from './WatchNotice';
import { isDeloadDate } from '../../domain/deload';
import { withoutWeekday } from '../../domain/text';

/**
 * Onde a tela do treino estava. Treino novo (ou que saiu da prévia) abre no topo, no exercício 1;
 * o mesmo treino, ao voltar de outra aba, volta onde estava. Antes a página vinha com a rolagem da
 * tela anterior e o treino abria lá no último exercício.
 */
let shown: { key: string; y: number; anchor: number | null; offset: number } | null = null;

/** O primeiro exercício que aparece abaixo do cabeçalho, para voltar com ele no mesmo lugar. */
function anchorOf(header: HTMLElement | null): { anchor: number | null; offset: number } {
  const below = header?.getBoundingClientRect().bottom ?? 0;
  for (const el of document.querySelectorAll<HTMLElement>('[data-workout] [id^="exercicio-"]')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > below) return { anchor: Number(el.id.slice('exercicio-'.length)), offset: r.top };
  }
  return { anchor: null, offset: 0 };
}
/** Altura do cabeçalho aberto, guardada para o espaço reservado já nascer certo (senão a rolagem pula ao voltar). */
let lastHeaderHeight = 0;

/**
 * Cabeçalho compacto depois de rolar um pouco (volta perto do topo). Os dois limites diferentes
 * evitam que ele fique piscando na divisa.
 */
function useCompactHeader(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setCompact(c => (c ? window.scrollY > 24 : window.scrollY > 96)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);
  return compact;
}

export function ActiveWorkout({ session }: { session: ActiveSession }) {
  const now = useNow(1000);
  const [finishing, setFinishing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // treino livre começa vazio: já abre a busca
  const [adding, setAdding] = useState(session.exercises.length === 0);
  const [switching, setSwitching] = useState(false);
  const keepScreenOn = useAppStore(s => s.data?.settings.keepScreenOn ?? true);
  // X10: pausado ou ainda na prévia, a tela pode apagar. Y8: e depois de 15 minutos sem mexer (fora do descanso)
  const resting = useRestStore(s => s.endsAt !== null);
  const idle = useIdle(IDLE_SCREEN_MS, resting);
  useWakeLock(keepScreenOn && !session.pausedAt && !session.preview && !idle);
  const progress = sessionProgress(session);
  // T20: o volume do treino até agora, somando as séries marcadas
  const volumeOpts = useVolumeOptions();
  const liveVolume = useMemo(() => { const w = sessionToWorkout(session, new Date()); return w ? workoutVolume(w, volumeOpts) : 0; }, [session, volumeOpts]);
  const run = useAppStore(s => s.run);
  const focus = useAppStore(s => s.data?.settings.focusMode ?? false);
  const total = session.exercises.length;
  const firstOpen = Math.max(0, session.exercises.findIndex(ex => !isExerciseDone(ex)));
  const [current, setCurrent] = useState(firstOpen);
  const at = Math.min(current, total - 1);
  // S1: no modo foco troca o exercício; na lista, rola até o cartão (o cabeçalho fixo fica por cima)
  const goTo = (i: number) => {
    if (focus) { setCurrent(i); return; }
    document.getElementById(`exercicio-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // W3: o relógio não conta as pausas
  const elapsed = activeMs(session, new Date(now)) / 1000;
  const update = useAppStore(s => s.updateSession);
  const paused = !!session.pausedAt;
  const pause = () => { update(s => pauseSession(s, new Date())); useRestStore.getState().pause(); };
  const resume = () => { update(s => resumeSession(s, new Date())); useRestStore.getState().resume(); };

  const pct = progress.setsTotal ? (progress.setsDone / progress.setsTotal) * 100 : 0;
  const shownKey = `${session.id}${session.preview ? ':previa' : ''}`;
  const headerRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const back = shown?.key === shownKey ? shown : null;
    shown = back ?? { key: shownKey, y: 0, anchor: null, offset: 0 };
    window.scrollTo({ top: back?.y ?? 0 });
    // as figuras dos exercícios carregam depois e a página ainda cresce: até a pessoa mexer (ou 1,5 s),
    // o exercício que estava no topo volta para o mesmo lugar
    let settling = back?.anchor != null;
    const align = () => {
      const el = settling && back?.anchor != null ? document.getElementById(`exercicio-${back.anchor}`) : null;
      if (el) window.scrollBy({ top: el.getBoundingClientRect().top - back!.offset });
    };
    const stop = () => { settling = false; };
    align();
    const ro = settling && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(align) : null;
    const root = document.querySelector('[data-workout]');
    if (ro && root) ro.observe(root);
    const timer = setTimeout(() => { stop(); ro?.disconnect(); }, 1500);
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (shown?.key !== shownKey || settling) return;
        shown.y = window.scrollY;
        Object.assign(shown, anchorOf(headerRef.current));
      });
    };
    const user = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    for (const ev of user) window.addEventListener(ev, stop, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(timer); ro?.disconnect(); cancelAnimationFrame(raf);
      for (const ev of user) window.removeEventListener(ev, stop);
      window.removeEventListener('scroll', onScroll);
    };
  }, [shownKey]);
  // cabeçalho fixo: encolhe ao rolar; o espaço reservado fica com a altura dele aberto, para a
  // lista não pular quando ele encolhe
  const compact = useCompactHeader();
  const [headerHeight, setHeaderHeight] = useState(lastHeaderHeight);
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el || compact) return;
    const measure = () => { lastHeaderHeight = el.offsetHeight; setHeaderHeight(el.offsetHeight); };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact, session.preview]);
  const title = withoutWeekday(session.dayName || 'Treino');
  const deload = useAppStore(s => (s.data ? isDeloadDate(s.data, session.date) : false));
  // T3: "Próximo" vai ao próximo exercício pendente; com todos feitos, segue a ordem
  const pending = nextOpenExercise(session.exercises, at);
  const nextTarget = pending ?? (at < total - 1 ? at + 1 : null);
  // T4: exercício por tempo (prancha) concluído: quando o último descanso acaba, o próximo aparece
  const ended = useRestStore(s => s.ended);
  const seenRest = useRef(useRestStore.getState().ended?.seq ?? 0);
  useEffect(() => {
    if (!ended || ended.seq <= seenRest.current) return;
    seenRest.current = ended.seq;
    const ex = ended.source === null ? undefined : session.exercises[ended.source];
    // V17: prancha e isometrias: a próxima série (ou o próximo exercício por tempo) começa sozinha
    if (ex?.mode === 'time' && (useAppStore.getState().data?.settings.autoHold ?? true)) {
      const nextSet = nextHoldSet(session, ended.source!);
      if (nextSet !== null) { startHold(session, ended.source!, nextSet); return; }
      const nextEx = nextOpenExercise(session.exercises, ended.source!);
      if (nextEx !== null) {
        goTo(nextEx);
        const first = nextHoldSet(session, nextEx);
        if (first !== null) startHold(session, nextEx, first);
        return;
      }
    }
    // T4: prancha concluída; W12 (opção): qualquer exercício concluído
    if (!ex || !isExerciseDone(ex) || (ex.mode !== 'time' && !useAppStore.getState().data?.settings.autoNextExercise)) return;
    const next = nextOpenExercise(session.exercises, ended.source!);
    if (next !== null) goTo(next);
    // só reage a um descanso novo; a sessão e o modo são lidos no momento em que ele termina
    // eslint-disable-next-line react-hooks/exhaustive-deps -- de propósito: só reage ao fim de um descanso
  }, [ended]);

  if (session.preview) return <WorkoutPreview session={session} />;

  return (
    <div data-workout="">
      {/* N3: cabeçalho fixo com tempo, séries e o botão de concluir sempre à mão; compacto ao rolar */}
      <header ref={headerRef} data-compacto={compact ? '' : undefined}
        className="safe-top fixed inset-x-0 top-0 z-20 border-b border-line bg-page/95 backdrop-blur">
      <div className={`mx-auto max-w-xl px-4 ${compact ? 'pb-2 pt-2' : 'pb-3 pt-3'}`}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            {/* sem o dia da semana ("Quarta: B: Costas" → "B: Costas"); aberto, até duas linhas (W17) */}
            <h1 title={session.dayName || 'Treino'} className={`break-words font-black leading-tight ${compact ? 'truncate text-base' : 'line-clamp-2 text-xl'}`}>{title}</h1>
            <p className={`text-muted tabular-nums ${compact ? 'truncate text-xs' : 'text-sm'}`}>
              {session.backdated ? `Treino de ${shortDate(session.date)} · ${session.backdated.durationMin} min` : `${paused ? 'Pausado · ' : ''}${formatClock(elapsed)}`} · {progress.setsDone}/{progress.setsTotal} séries{liveVolume > 0 ? ` · ${formatNumber(liveVolume)} kg` : ''}{deload ? ' · deload' : ''}
            </p>
          </div>
          {compact ? (
            // compacto: só pausar e concluir; ajustes, modo foco e trocar voltam ao subir
            !session.backdated && (
              <button type="button" onClick={paused ? resume : pause} aria-label={paused ? 'Continuar o treino' : 'Pausar o treino'}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
                <Icon name={paused ? 'continuar' : 'pausar'} />
              </button>
            )
          ) : (
            <>
              <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Ajustes do treino"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
                <Icon name="ajustes" />
              </button>
              <button type="button" onClick={() => run((d, t) => updateSettings(d, { focusMode: !focus }, t))} aria-pressed={focus}
                aria-label={focus ? 'Ver todos os exercícios' : 'Um exercício por vez'}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
                <Icon name={focus ? 'opcoes' : 'treino'} />
              </button>
            </>
          )}
          <button type="button" onClick={() => setFinishing(true)}
            className="h-11 shrink-0 rounded-xl bg-primary px-4 font-bold text-white">
            Concluir
          </button>
        </div>
        <SetTicks session={session} pct={pct} />
        {/* S1: um número por exercício, preenchido conforme avança; toque leva até ele */}
        <ol aria-label="Exercícios do treino" className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {session.exercises.map((ex, i) => {
            const isDone = isExerciseDone(ex);
            const started = !isDone && ex.sets.some(x => x.done);
            const here = focus && i === at;
            return (
              <li key={`${ex.slotId}-${i}`} className="shrink-0">
                <button type="button" onClick={() => goTo(i)} aria-label={`Ir para ${ex.name}${isDone ? ', concluído' : started ? ', em andamento' : ''}`}
                  aria-current={here ? 'step' : undefined}
                  className={`flex items-center justify-center rounded-full text-sm font-bold tabular-nums ${compact ? 'size-8' : 'size-9'} ${
                    isDone ? 'bg-success text-white' : started ? 'border-2 border-primary text-ink' : 'bg-surface-2 text-muted'
                  } ${here ? 'ring-2 ring-primary ring-offset-2 ring-offset-page' : ''}`}>
                  {i + 1}
                </button>
              </li>
            );
          })}
        </ol>
        {!compact && <div className="mt-1 flex items-center gap-4">
          {/* W3: pausar o relógio e o descanso */}
          {!session.backdated && (
            <button type="button" onClick={paused ? resume : pause} aria-label={paused ? 'Continuar o treino' : 'Pausar o treino'}
              className="flex h-9 items-center gap-1 text-sm font-semibold text-muted">
              <Icon name={paused ? 'continuar' : 'pausar'} className="size-4" />{paused ? 'Continuar' : 'Pausar'}
            </button>
          )}
          <button type="button" onClick={() => setSwitching(true)} className="h-9 text-sm font-semibold text-muted">
            Trocar ou cancelar treino
          </button>
        </div>}
      </div>
      </header>
      <div aria-hidden="true" style={{ height: headerHeight }} />

      {/* W3: pausado: relógio e descanso parados até continuar (ou marcar uma série) */}
      {paused && (
        <section aria-label="Treino pausado" className="mt-3 flex items-center gap-3 rounded-2xl border border-warning/60 bg-surface p-4">
          <p className="flex-1 text-sm"><span className="block font-bold">Treino pausado</span>O relógio e o descanso estão parados.</p>
          <button type="button" onClick={resume} className="h-11 rounded-xl bg-primary px-4 font-bold text-white">Continuar</button>
        </section>
      )}
      <DayNote session={session} />
      <LeftoversNotice session={session} />
      <ProgressionNotice session={session} />
      <WatchNotice session={session} />
      <WeighInNotice session={session} />
      <DailyFormNotice session={session} />
      {session.exercises.length === 0 && (
        <p className="mt-4 rounded-2xl border border-line bg-surface p-4 text-muted">Treino livre: adicione os exercícios que for fazer. Ele entra no histórico como qualquer treino.</p>
      )}
      {/* R5: descanso, som, gesto e carga sem sair do treino */}
      <Sheet title="Ajustes do treino" open={settingsOpen} onClose={() => setSettingsOpen(false)}>
        <div className="px-1 pb-3"><WorkoutSettingsFields openFirst /></div>
      </Sheet>

      {focus && total > 0 ? (
        // N5: um exercício por vez, com navegação; o próximo pendente fica a um toque
        <div className="mt-4 space-y-3">
          <nav aria-label="Exercícios" className="flex items-center gap-2">
            <button type="button" disabled={at === 0} onClick={() => setCurrent(at - 1)} aria-label="Exercício anterior"
              className="flex size-11 items-center justify-center rounded-xl bg-surface-2 disabled:opacity-40"><Icon name="subir" className="size-6 -rotate-90" /></button>
            <p className="flex-1 text-center font-semibold" aria-live="polite">Exercício {at + 1}/{total}</p>
            <button type="button" disabled={nextTarget === null} onClick={() => { if (nextTarget !== null) setCurrent(nextTarget); }} aria-label="Próximo exercício"
              className={`flex size-11 items-center justify-center rounded-xl disabled:opacity-40 ${isExerciseDone(session.exercises[at]!) ? 'bg-primary text-white' : 'bg-surface-2'}`}>
              <Icon name="subir" className="size-6 rotate-90" />
            </button>
          </nav>
          {/* N15: deslizar o cartão troca de exercício (esquerda: o próximo, como o botão; direita: o anterior) */}
          <SwipeNav onPrev={at > 0 ? () => setCurrent(at - 1) : undefined} onNext={nextTarget !== null ? () => setCurrent(nextTarget) : undefined}>
            <ExerciseCard key={`${session.exercises[at]!.slotId}-${at}`} session={session} index={at} alwaysOpen onGoTo={setCurrent} />
          </SwipeNav>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {session.exercises.map((ex, i) => (
            <div key={`${ex.slotId}-${i}`} id={`exercicio-${i}`} className="scroll-mt-[calc(8.5rem+env(safe-area-inset-top))]"><ExerciseCard session={session} index={i} /></div>
          ))}
        </div>
      )}
      {/* M18: mais um exercício sem sair do treino */}
      <button type="button" onClick={() => setAdding(true)}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line font-semibold text-muted">
        <Icon name="mais" className="size-5" /> Adicionar exercício
      </button>
      <AddToWorkoutSheet open={adding} session={session} onClose={() => setAdding(false)}
        onAdded={() => { if (focus) setCurrent(session.exercises.length); }} />

      <FinishSheet open={finishing} onClose={() => setFinishing(false)} session={session} />
      <HoldBar session={session} />

      <SwitchSheet open={switching} onClose={() => setSwitching(false)} session={session} />
    </div>
  );
}

/** Desistir do treino ou trocar pelo de outro dia; as séries marcadas são perdidas. */
function SwitchSheet({ open, onClose, session }: { open: boolean; onClose: () => void; session: ActiveSession }) {
  const plan = useAppStore(s => s.data?.plans[session.planId]);
  const start = useAppStore(s => s.startWorkout);
  const discard = useAppStore(s => s.discardWorkout);
  const done = sessionProgress(session).setsDone;
  const [confirm, setConfirm] = useState(false);
  const lose = done === 0 ? '' : done === 1 ? 'A série marcada não será salva.' : `As ${done} séries marcadas não serão salvas.`;
  const close = () => { setConfirm(false); onClose(); };
  const cancel = () => { discard(); useRestStore.getState().stop(); close(); };
  const swap = (key: (typeof DAY_KEYS)[number]) => {
    if (done > 0 && !window.confirm(`Trocar de treino? ${lose}`)) return;
    useRestStore.getState().stop();
    if (start(session.planId, key)) close();
  };
  const days = plan ? DAY_KEYS.filter(k => k !== session.dayKey && plan.days[k].exercises.length > 0) : [];
  // M48: juntar outro dia do plano a este treino (ex.: + abdômen), sem perder o que já foi feito
  const update = useAppStore(s => s.updateSession);
  const data = useAppStore(s => s.data);
  const joinable = days.filter(k => !session.joined?.includes(joinKey(session.planId, k)));
  // os dias de outros planos também (ex.: o treino de abdômen de um plano à parte)
  const others = data && session.planId ? Object.values(data.plans).filter(p => p.id !== session.planId).flatMap(p =>
    DAY_KEYS.filter(k => p.days[k].exercises.length > 0 && !session.joined?.includes(joinKey(p.id, k)))
      .map(k => ({ plan: p, key: k, title: p.rotation ? rotationTitle(p, k) : dayTitle(p.days[k], k).title }))) : [];
  const join = (key: (typeof DAY_KEYS)[number], planId = session.planId) => {
    if (!data) return;
    update(s => joinDay(s, data, key, planId));
    close();
  };
  return (
    <Sheet title="Trocar ou cancelar treino" open={open} onClose={close}>
      {days.length > 0 && <p className="px-1 pb-2 text-sm font-semibold text-muted">Fazer outro treino no lugar</p>}
      <ul className="space-y-2">
        {days.map(k => {
          const title = dayTitle(plan!.days[k], k).title;
          return (
            <li key={k}>
              <button type="button" onClick={() => swap(k)} aria-label={`Trocar por ${title}`}
                className="w-full rounded-xl bg-surface-2 px-3 py-3 text-left">
                <span className="block font-semibold">{title}</span>
                <span className="text-sm text-muted">{plural(plan!.days[k].exercises.length, 'exercício', 'exercícios')}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {joinable.length > 0 && (
        <>
          <p className="px-1 pb-2 pt-4 text-sm font-semibold text-muted">Juntar outro treino a este</p>
          <ul className="space-y-2">
            {joinable.map(k => {
              const title = dayTitle(plan!.days[k], k).title;
              return (
                <li key={k}>
                  <button type="button" onClick={() => join(k)} aria-label={`Juntar ${title}`}
                    className="w-full rounded-xl border border-line px-3 py-3 text-left">
                    <span className="block font-semibold">+ {title}</span>
                    <span className="text-sm text-muted">{plural(plan!.days[k].exercises.length, 'exercício', 'exercícios')} no fim deste treino</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {others.length > 0 && (
        <>
          <p className="px-1 pb-2 pt-4 text-sm font-semibold text-muted">Juntar um treino de outro plano</p>
          <ul className="space-y-2">
            {others.map(o => (
              <li key={`${o.plan.id}-${o.key}`}>
                <button type="button" onClick={() => join(o.key, o.plan.id)} aria-label={`Juntar ${o.title}, do plano ${o.plan.name}`}
                  className="w-full rounded-xl border border-line px-3 py-3 text-left">
                  <span className="block font-semibold">+ {o.title}</span>
                  <span className="text-sm text-muted">{o.plan.name} · {plural(o.plan.days[o.key].exercises.length, 'exercício', 'exercícios')}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {lose && <p className="mt-3 px-1 text-sm text-warning">{lose}</p>}
      {confirm ? (
        <button type="button" onClick={cancel}
          className="mt-3 h-12 w-full rounded-xl border border-danger text-base font-bold text-danger">
          Confirmar: cancelar sem salvar
        </button>
      ) : (
        <button type="button" onClick={() => (done > 0 ? setConfirm(true) : cancel())}
          className="mt-3 h-12 w-full rounded-xl text-base font-semibold text-danger">
          Cancelar treino
        </button>
      )}
    </Sheet>
  );
}

function FinishSheet({ open, onClose, session }: { open: boolean; onClose: () => void; session: ActiveSession }) {
  const finish = useAppStore(s => s.finishWorkout);
  const discard = useAppStore(s => s.discardWorkout);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const p = sessionProgress(session);

  function done() {
    const id = session.id;
    if (finish() === 'saved') {
      useRestStore.getState().stop();
      useWorkoutUi.getState().showSummary(id);
      onClose();
    }
  }

  return (
    <Sheet title="Concluir treino" open={open} onClose={() => { setConfirmDiscard(false); onClose(); }}>
      {p.setsDone === 0 && !session.exercises.some(e => e.cardio?.done) ? (
        <p className="text-base text-muted">Nenhuma série marcada ainda. Marque o que você fez para registrar o treino.</p>
      ) : (
        <>
          {/* O5: mostra séries feitas, não só exercícios inteiros */}
          <p className="text-base">
            {plural(p.setsDone, 'série feita', 'séries feitas')} de {p.setsTotal} · {p.exercisesDone} de {plural(p.exercisesTotal, 'exercício completo', 'exercícios completos')}
          </p>
          {!p.complete && <p className="mt-1 text-sm text-warning">Treino incompleto: só as séries marcadas entram no histórico, e o check-in vale meio XP.</p>}
          <button type="button" onClick={done} className="mt-4 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">
            {p.complete ? 'Finalizar treino' : 'Finalizar assim'}
          </button>
        </>
      )}
      <button type="button" onClick={onClose} className="mt-2 h-12 w-full rounded-xl bg-surface-2 text-base font-bold">Continuar treinando</button>
      {confirmDiscard ? (
        <button type="button" onClick={() => { discard(); useRestStore.getState().stop(); setConfirmDiscard(false); onClose(); }}
          className="mt-2 h-12 w-full rounded-xl border border-danger text-base font-bold text-danger">
          Confirmar: descartar sem salvar
        </button>
      ) : (
        <button type="button" onClick={() => setConfirmDiscard(true)} className="mt-2 h-12 w-full text-base font-semibold text-danger">Descartar treino</button>
      )}
    </Sheet>
  );
}

/** Explica uma vez a progressão automática (3.3), no primeiro treino em que ela sugere algo. */
function ProgressionNotice({ session }: { session: ActiveSession }) {
  const seen = useAppStore(s => !s.data || !!s.data.meta.hintsSeen.progressao);
  const run = useAppStore(s => s.run);
  if (seen || !session.exercises.some(e => e.progression)) return null;
  const dismiss = (off: boolean) => run((d, now) => {
    const seenNow = updateMeta(d, { hintsSeen: { progressao: true } });
    return off ? updateSettings(seenNow.data, { loadSource: 'last', autoProgression: false }, now) : seenNow;
  });
  return (
    <section role="note" className="mt-3 rounded-2xl border border-primary bg-surface p-4">
      <h2 className="font-bold">Novidade: carga sugerida</h2>
      <p className="mt-1 text-sm text-muted">
        O treino agora abre com a carga sugerida pelo seu histórico. A linha embaixo de cada exercício diz o porquê:
        sobe quando você fez todas as repetições do topo da faixa (no máximo uma vez por semana), mantém quando faltou alguma. Dá para mudar em Perfil → Treino.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => dismiss(false)} className="h-11 rounded-xl bg-primary px-4 font-bold text-white">Entendi</button>
        <button type="button" onClick={() => dismiss(true)} className="h-11 rounded-xl bg-surface-2 px-4 font-semibold">Prefiro repetir a última carga</button>
      </div>
    </section>
  );
}

/** Até quantas séries a barra mostra uma marca por série; acima disso, a barra contínua. */
const MAX_TICKS = 40;

/**
 * A barra do treino com uma marca por série (o cardio é uma marca): feita em verde, aquecimento em
 * tom de atenção. Dá para contar quantas faltam sem abrir os exercícios.
 */
function SetTicks({ session, pct }: { session: ActiveSession; pct: number }) {
  const ticks = session.exercises.flatMap(ex => (ex.mode === 'cardio'
    ? [{ done: !!ex.cardio?.done, warmup: false }]
    : ex.sets.map(s => ({ done: s.done, warmup: s.kind === 'warmup' }))));
  if (!ticks.length || ticks.length > MAX_TICKS) {
    return (
      <div className="mt-2 h-1.5 rounded-full bg-surface-2" aria-hidden="true">
        <div className="h-1.5 rounded-full bg-success transition-[width]" style={{ width: `${pct}%` }} />
      </div>
    );
  }
  return (
    <div className="mt-2 flex h-1.5 gap-0.5" aria-hidden="true" data-testid="marcas-de-series">
      {ticks.map((t, i) => (
        <span key={i} className={`h-full flex-1 rounded-sm ${t.done ? (t.warmup ? 'bg-success/60' : 'bg-success') : t.warmup ? 'bg-warning/30' : 'bg-surface-2'}`} />
      ))}
    </div>
  );
}

/** Y28: a observação do treino no plano, no topo; longa, fica em três linhas até tocar em "Ver tudo". */
function DayNote({ session }: { session: ActiveSession }) {
  const note = useAppStore(s => s.data?.plans[session.planId]?.days[session.dayKey]?.note?.trim());
  const [open, setOpen] = useState(false);
  if (!note) return null;
  const long = note.length > 140 || note.split('\n').length > 3;
  return (
    <section aria-label="Observação do treino" className="mt-3 rounded-2xl border border-line bg-surface p-4 text-sm">
      <p className={`whitespace-pre-line ${long && !open ? 'line-clamp-3' : ''}`}><span aria-hidden>✎ </span>{note}</p>
      {long && <button type="button" onClick={() => setOpen(o => !o)} className="mt-1 h-9 font-semibold text-primary">{open ? 'Ver menos' : 'Ver tudo'}</button>}
    </section>
  );
}
