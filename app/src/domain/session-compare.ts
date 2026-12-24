// KT15.3: o treino em andamento como um roteiro de ações, para comparar com o motor em Kotlin (SessionScript.kt
// executa as mesmas). Os casos de contrato usam o mesmo formato, descrito no README de tests/contratos/treino.
import { isAssisted } from './assisted';
import type { DayKey } from './ai-plan';
import { writeSet } from './engine-compare';
import type { AppData, DailyForm, LightKind, SetTechnique, Workout } from './model';
import { nextSetHint, restAlarmBody } from './next-set';
import {
  activeMs, addExerciseToSession, addLeftovers, addSet, addWarmupSet, adjustWeights, answerPause, canReopen, completeExercise, duplicateSet, forgottenEnd, forgottenState,
  insertSet, joinDay, lightenSession, nextOpenExercise, pauseSession, removeExerciseFromSession, removeSet, removeWarmupSet, reopenSession, repeatSession, restAfterMark, resumeSession,
  sessionProgress, sessionToWorkout, setExerciseLock, setExerciseRest, setNote, setSessionForm, setSetEffort, setSetNote, setSetRest, startFreeSession, startFromPreview, startPastSession,
  startSession, swapExercise, toggleFailure, toggleSet, toggleSupersetWithNext, toggleTechnique, updateCardio, updateSet, type ActiveSession, type SessionExercise, type SessionSet
} from './session';
import { setTrends, previousWorkSets, TREND_ARROW } from './set-compare';
import { bestsBefore, recordHint, trophiesFor } from './set-records';

type Arg = string | number | boolean | null | Record<string, string | number | boolean>;
/** `[ação, ...argumentos]`; exercício e série são posições, a partir de 0. */
export type Action = readonly [string, ...Arg[]];
export interface SessionAsk {
  plan: string; day: DayKey; now: number; actions: readonly Action[];
  /** Na rotação, o nome sem o dia da semana (o Kotlin o recebe pronto). */
  name?: string;
  /** Começar de outro jeito: treino livre ou de um dia passado. */
  free?: true; past?: { date: string; time: string; minutes: number };
}
/** `exercicios` e `marcas`: um texto por exercício. `treino`: o que iria para o histórico. */
export interface SessionAnswer { sessao: string; exercicios: string[]; marcas: string[]; respostas: string[]; treino: string[] }

const flag = (on: unknown, text: string) => (on ? [text] : []);
const setText = (s: SessionSet) => [
  writeSet(s), ...flag(s.done, 'ok'), ...flag(s.at, `@${s.at?.slice(11, 19)}`), ...flag(s.rest !== undefined, `d${s.rest}`), ...flag(s.note, `"${s.note}"`)
].join(' ');
const cardioText = (c: { minutes: number; km?: number; level?: number }) => `${c.minutes} min ${c.km ?? 0} km${c.level ? ` nível ${c.level}` : ''}`;
const formText = (f: DailyForm) => `sono ${f.sono ?? '-'} energia ${f.energia ?? '-'} dor ${f.dor ?? '-'} estresse ${f.estresse ?? '-'}`;

function exerciseText(ex: SessionExercise): string {
  const p = ex.progression;
  return [
    `${ex.name} [${ex.slotId}] ${ex.mode}`, ex.sets.map(setText).join(' · '), ...flag(ex.optional, 'opcional'), ...flag(ex.seconds, `${ex.seconds} s`), ...flag(ex.repHold, `segura ${ex.repHold}`),
    ...(ex.cardio ? [`${cardioText(ex.cardio)}${ex.cardio.done ? ' ok' : ''}`] : []), ...flag(ex.note, `nota ${ex.note}`), ...flag(ex.restSeconds !== undefined, `descanso ${ex.restSeconds}`),
    ...flag(ex.perSide, 'por lado'), ...flag(ex.sideRestSeconds, `entre lados ${ex.sideRestSeconds}`), ...flag(ex.tip, `dica ${ex.tip}`), ...flag(ex.alternatives.length, `reservas ${ex.alternatives.map(a => `${a.name} ${a.mode}`).join(', ')}`),
    ...flag(ex.swappedFrom, `no lugar de ${ex.swappedFrom}`), ...flag(ex.superset, `superset ${ex.superset}`), ...flag(ex.supersetRest, `pausa ${ex.supersetRest}`),
    ...flag(ex.fromDay, `de ${ex.fromPlan ? `${ex.fromPlan} ` : ''}${ex.fromDay}`), ...flag(ex.lockWeight, 'travado'), ...flag(ex.stack, `${ex.owned ?? 'pilha'} ${ex.stack?.join(' ')}`),
    ...(ex.autoWarmup ? [`rampa ${ex.autoWarmup.bar ?? '-'} ${ex.autoWarmup.step}`] : []), ...(p ? [`${p.kind} ${p.reps}x${p.weight}${p.pause ? ` volta ${p.pause.days}` : ''}: ${p.reason}`] : [])
  ].join(' | ');
}

function workoutText(w: Workout): string[] {
  return [
    [`${w.date} ${w.startedAt} ${w.endedAt}`, `${w.durationMin ?? '-'} min`, `${w.planId || '-'} ${w.dayKey} ${w.dayName}`, ...flag(w.light, `leve ${w.light}`), ...(w.form ? [formText(w.form)] : []), ...flag(w.skipped, `faltou ${w.skipped?.join(', ')}`)].join(' | '),
    ...w.entries.map(e => [
      `${e.name} ${e.mode}`, e.sets.map(s => setText({ ...s, done: false })).join(' · '), ...(e.cardio ? [cardioText(e.cardio)] : []), ...flag(e.note, `nota ${e.note}`), ...flag(e.perSide, 'por lado'), ...flag(e.added, 'acrescentado'),
      ...flag(e.slot, `slot ${e.slot}`), ...flag(e.slotDay, `dia ${e.slotDay}`), ...flag(e.slotPlan, `plano ${e.slotPlan}`)
    ].join(' | '))
  ];
}

/** Setas, troféus e o que falta para o próximo recorde, como na tela do treino. */
function marksText(data: AppData, s: ActiveSession, ex: SessionExercise): string {
  const trends = setTrends(previousWorkSets(data.workouts, ex.key, { date: s.date, id: s.id, startedAt: s.startedAt, ...(s.light ? { light: s.light } : {}) }, ex.mode), ex.sets, ex.mode, isAssisted(ex.name));
  const trophies = trophiesFor(ex.sets, bestsBefore(data.workouts, ex.key, s), ex.mode), next = ex.sets.find(x => x.kind === 'work' && !x.done);
  return `${ex.sets.map((_s, i) => [trends[i] ? TREND_ARROW[trends[i]] : '-', ...trophies.kinds[i]!].join('+')).join(' ')} | ${(next && recordHint(next, trophies.after, ex.mode)) ?? '-'}`;
}

/** Executa o roteiro. Sem treino para abrir, nulo. */
export function runSession(data: AppData, ask: SessionAsk, readSet: (text: string) => SessionSet = () => { throw new Error('sem leitor de séries'); }): SessionAnswer | null {
  let now = ask.now;
  const at = () => new Date(now), answers: string[] = [], { settings } = data;
  const opened = ask.free ? startFreeSession(at(), 's') : ask.past ? startPastSession(data, ask.plan, ask.day, ask.past.date, ask.past.time, ask.past.minutes, 's') : startSession(data, ask.plan, ask.day, at(), 's');
  if (!opened) return null;
  let s: ActiveSession = opened;
  ask.actions.forEach(([what, ...args], step) => {
    const n = (i: number) => args[i] as number, text = (i: number) => args[i] as string, rest = (i: number) => (args[i] as number | null) ?? undefined, patch = (args.at(-1) ?? {}) as Record<string, never>;
    switch (what) {
      case 'esperar': now += n(0) * 1000; break;
      case 'marcar': {
        s = toggleSet(s, n(0), n(1), at());
        const { seconds, goTo } = restAfterMark(s, n(0), n(1), settings);
        answers.push(`${seconds} s${goTo === null ? '' : ` → ${goTo}`} · ${restAlarmBody(s, n(0))}`);
        break;
      }
      case 'mudar': s = updateSet(s, n(0), n(1), patch); break;
      case 'travar': s = setExerciseLock(s, n(0), args[1] as boolean); break;
      case 'descanso': s = setExerciseRest(s, n(0), rest(1)); break;
      case 'descanso da serie': s = setSetRest(s, n(0), n(1), rest(2)); break;
      case 'mais serie': s = addSet(s, n(0)); break;
      case 'mais aquecimento': s = addWarmupSet(s, n(0)); break;
      case 'menos aquecimento': s = removeWarmupSet(s, n(0)); break;
      case 'tirar serie': s = removeSet(s, n(0), n(1)); break;
      case 'falha': s = toggleFailure(s, n(0), n(1)); break;
      case 'tecnica': s = toggleTechnique(s, n(0), n(1), args[2] as SetTechnique); break;
      case 'esforco': s = setSetEffort(s, n(0), n(1), args[2] as number | null); break;
      case 'nota da serie': s = setSetNote(s, n(0), n(1), text(2)); break;
      case 'copiar serie': s = duplicateSet(s, n(0), n(1)); break;
      case 'devolver serie': s = insertSet(s, n(0), n(1), readSet(text(2))); break;
      case 'concluir': s = completeExercise(s, n(0), args[1] as boolean, at()); break;
      case 'cardio': s = updateCardio(s, n(0), patch); break;
      case 'nota': s = setNote(s, n(0), text(1)); break;
      case 'ajustar': s = adjustWeights(s, n(0), n(1)); break;
      case 'volta da pausa': s = answerPause(s, n(0), n(1)); break;
      case 'trocar': s = swapExercise(s, data, n(0), text(1)); break;
      case 'acrescentar': s = addExerciseToSession(s, data, text(0)); break;
      case 'tirar exercicio': s = removeExerciseFromSession(s, n(0)); break;
      case 'check-in': s = setSessionForm(s, patch); break;
      case 'leve': s = lightenSession(s, args[0] as LightKind, settings); break;
      case 'juntar': s = args[1] ? joinDay(s, data, args[0] as DayKey, text(1)) : joinDay(s, data, args[0] as DayKey); break;
      case 'sobras': s = addLeftovers(s, data, args as string[]); break;
      case 'superset': s = { ...s, exercises: toggleSupersetWithNext(s.exercises, n(0), () => `novo-${step}`) }; break;
      case 'pausar': s = pauseSession(s, at()); break;
      case 'continuar': s = resumeSession(s, at()); break;
      case 'previa': s = { ...s, preview: true }; break;
      case 'comecar': s = startFromPreview(s, at()); break;
      case 'mexer': s = { ...s, lastActivityAt: at().toISOString() }; break;
      case 'esquecido': answers.push(`${forgottenState(s, at(), n(0))} ${forgottenEnd(s, settings.restSeconds, at()).toISOString()}`); break;
      case 'proximo': answers.push(`${nextOpenExercise(s.exercises, n(0)) ?? '-'} · ${nextSetHint(s, n(0)) ?? '-'}`); break;
      // salva e abre de novo, como faz quem volta a um treino salvo sozinho ou repete o de hoje
      case 'reabrir': case 'repetir': {
        const w = sessionToWorkout(s, at());
        now += n(0) * 1000;
        if (!w) break;
        if (what === 'reabrir') answers.push(canReopen({ ...w, autoFinished: true }, at()) ? 'dá para reabrir' : 'já é histórico');
        s = (what === 'reabrir' ? reopenSession(data, w, at()) : repeatSession(data, w, at(), 'r')) ?? s;
        break;
      }
      default: throw new Error(`ação "${what}"`);
    }
  });
  const p = sessionProgress(s), saved = sessionToWorkout(s, at());
  return {
    sessao: [
      `${s.id} ${s.date} ${s.startedAt}`, `${s.planId || '-'} ${s.dayKey} ${s.dayName}`, `${p.exercisesDone}/${p.exercisesTotal} exercícios ${p.setsDone}/${p.setsTotal} séries${p.complete ? ' completo' : ''}`, `${activeMs(s, at()) / 1000} s`,
      ...flag(s.pausedAt, `pausado ${s.pausedAt}`), ...flag(s.lastActivityAt, `mexeu ${s.lastActivityAt}`), ...flag(s.light, `leve ${s.light}`), ...(s.form ? [formText(s.form)] : []), ...flag(s.joined?.length, `juntou ${s.joined?.join(', ')}`)
    ].join(' | '),
    exercicios: s.exercises.map(exerciseText), marcas: s.exercises.map(ex => marksText(data, s, ex)), respostas: answers, treino: saved ? workoutText(saved) : []
  };
}

/**
 * O treino de um dia do plano, do começo ao fim, para os dados de verdade: marca, muda a carga, usa a reserva,
 * reabre e conclui. As posições seguem o tamanho do dia; ação que não cabe não muda nada, nos dois motores.
 */
export function usualActions(exercises: number): Action[] {
  const each = Array.from({ length: exercises }, (_, i): Action[] => [
    ['marcar', i, 0], ['esperar', 95], ...(i % 3 === 0 ? [['ajustar', i, 2.5] as const, ['marcar', i, 1] as const] : []), ...(i % 3 === 1 ? [['mudar', i, 1, { reps: 9 }] as const, ['esforco', i, 1, 8] as const, ['copiar serie', i, 1] as const] : []),
    ...(i % 3 === 2 ? [['mais aquecimento', i] as const, ['tecnica', i, 3, 'drop'] as const] : []), ['esperar', 60], ['proximo', i]
  ]).flat();
  return [...each, ['concluir', 0, true], ['esquecido', 30], ['reabrir', 600], ['superset', 0], ['marcar', 0, 0], ['marcar', 0, 0], ...Array.from({ length: Math.ceil(exercises / 2) }, (_, i): Action => ['concluir', i * 2, true])];
}
