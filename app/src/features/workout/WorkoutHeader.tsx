import { useMemo, type Ref } from 'react';
import { isExerciseDone, sessionProgress, sessionToWorkout, type ActiveSession } from '../../domain/session';
import { workoutVolume } from '../../domain/workouts';
import { useVolumeOptions } from '../../hooks/use-volume-options';
import { Icon } from '../../ui/Icon';
import { formatClock, formatNumber, shortDate } from '../../ui/format';

const ICON_BUTTON = 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted';

/**
 * N3: cabeçalho fixo do treino, compacto ao rolar. KT09: o nome tem a linha só para ele; embaixo, o
 * tempo e as séries com pausar, opções e concluir. O resto fica em "Opções do treino".
 */
export function WorkoutHeader({ ref, session, title, compact, elapsed, deload, current, onPause, onOptions, onFinish, onGoTo }: {
  ref: Ref<HTMLElement>;
  session: ActiveSession;
  title: string;
  compact: boolean;
  /** Segundos de treino, sem as pausas. */
  elapsed: number;
  deload: boolean;
  /** Exercício à vista no modo "um por vez"; nulo na lista. */
  current: number | null;
  onPause: () => void;
  onOptions: () => void;
  onFinish: () => void;
  onGoTo: (index: number) => void;
}) {
  const progress = sessionProgress(session);
  const paused = !!session.pausedAt;
  // T20: o volume do treino até agora, somando as séries marcadas
  const volumeOpts = useVolumeOptions();
  const liveVolume = useMemo(() => { const w = sessionToWorkout(session, new Date()); return w ? workoutVolume(w, volumeOpts) : 0; }, [session, volumeOpts]);
  const pct = progress.setsTotal ? (progress.setsDone / progress.setsTotal) * 100 : 0;
  return (
    <header ref={ref} data-compacto={compact ? '' : undefined}
      className="safe-top fixed inset-x-0 top-0 z-20 border-b border-line bg-page/95 backdrop-blur">
      <div className={`mx-auto max-w-xl px-4 ${compact ? 'pb-1 pt-1.5' : 'pb-2 pt-3'}`}>
        {/* sem o dia da semana ("Quarta: B: Costas" → "B: Costas"); aberto, até duas linhas (W17) */}
        <h1 title={session.dayName || 'Treino'} className={`break-words font-black leading-tight ${compact ? 'truncate text-base' : 'line-clamp-2 text-xl'}`}>{title}</h1>
        <div className="mt-0.5 flex flex-wrap items-center justify-end gap-x-2">
          <p className={`line-clamp-2 min-w-0 flex-1 leading-tight text-muted tabular-nums ${compact ? 'basis-20 text-xs' : 'basis-28 text-sm'}`}>
            {session.backdated ? `Treino de ${shortDate(session.date)} · ${session.backdated.durationMin} min` : `${paused ? 'Pausado · ' : ''}${formatClock(elapsed)}`} · {progress.setsDone}/{progress.setsTotal} séries{liveVolume > 0 ? ` · ${formatNumber(liveVolume)} kg` : ''}{deload ? ' · deload' : ''}
          </p>
          <div className="flex shrink-0 gap-2">
            {/* W3: pausar o relógio e o descanso */}
            {!session.backdated && (
              <button type="button" onClick={onPause} aria-label={paused ? 'Continuar o treino' : 'Pausar o treino'} className={ICON_BUTTON}>
                <Icon name={paused ? 'continuar' : 'pausar'} />
              </button>
            )}
            {!compact && <button type="button" onClick={onOptions} aria-label="Opções do treino" className={ICON_BUTTON}><Icon name="opcoes" /></button>}
            <button type="button" onClick={onFinish} className="h-11 shrink-0 rounded-xl bg-primary px-4 font-bold text-white">Concluir</button>
          </div>
        </div>
        <SetTicks session={session} pct={pct} />
        {/* S1: um número por exercício, preenchido conforme avança; toque leva até ele. O círculo é menor que a área de toque */}
        <ol aria-label="Exercícios do treino" className="-mx-1 flex overflow-x-auto">
          {session.exercises.map((ex, i) => {
            const isDone = isExerciseDone(ex);
            const started = !isDone && ex.sets.some(x => x.done);
            const here = i === current;
            return (
              <li key={`${ex.slotId}-${i}`} className="shrink-0">
                <button type="button" onClick={() => onGoTo(i)} aria-label={`Ir para ${ex.name}${isDone ? ', concluído' : started ? ', em andamento' : ''}`}
                  aria-current={here ? 'step' : undefined} className="flex size-11 items-center justify-center">
                  <span className={`flex size-8 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                    isDone ? 'bg-success text-white' : started ? 'border-2 border-primary text-ink' : 'bg-surface-2 text-muted'
                  } ${here ? 'ring-2 ring-primary ring-offset-2 ring-offset-page' : ''}`}>{i + 1}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </header>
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
