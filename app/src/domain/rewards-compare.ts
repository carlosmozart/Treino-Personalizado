// KT15.4: calendário e recompensas como um roteiro de ações, para comparar com o motor em Kotlin
// (RewardScript.kt responde igual). Depois de cada ação as conquistas são conferidas, como na store.
import { achievementList, unlockAchievements } from './achievements';
import * as actions from './actions';
import type { DayKey } from './ai-plan';
import { currentChallenges, daysLeftInMonth } from './challenges';
import { setDateExtras } from './date-extras';
import { fromDateKey, toDateKey, type DateKey } from './dates';
import { nextWorkoutAfterToday, progressCard, todayCard, waterCard, weekStrip, type TodayCard } from './home';
import type { AppData, DayNoteReason, Plan } from './model';
import { moveTargets, moveWorkout, undoMove } from './reschedule';
import type { RewardEvent } from './rewards';
import { addSlot, longestRestRun, moveSlot, removeSlot, restartRotation, rotationLetter, rotationState, rotationTitle, setNextSlot, setRotationPerWeek, type RotationSlot } from './rotation';
import { allocateRpgPoint, chooseRpgClass, markRpgCelebrated, pendingCelebration, rpgView, setRpgEnabled } from './rpg';
import type { StatId } from '../data/rpg-classes';

export type RewardAction = readonly [what: string, ...args: unknown[]];
export interface RewardAsk {
  now: number;
  /** Os treinos e as presenças deste dia em diante saem, para serem refeitos com `salvar`. */
  from?: DateKey;
  actions: readonly RewardAction[];
}
export interface RewardAnswer { passos: string[]; saldo: string[]; dados: string[]; inicio: string[]; rotacao: string[]; conquistas: string[]; catalogo: string[]; desafios: string[]; personagem: string[] }
export const REWARD_PARTS = ['passos', 'saldo', 'dados', 'inicio', 'rotacao', 'conquistas', 'catalogo', 'desafios', 'personagem'] as const;

const keys = (o: object | undefined) => Object.keys(o ?? {}).sort();
const pairs = <T>(o: Record<string, T> | undefined, text: (v: T) => unknown) => keys(o).map(k => `${k} ${text(o![k]!)}`).join(', ') || '-';

function eventText(e: RewardEvent): string {
  switch (e.kind) {
    case 'xp': return `xp ${e.amount} ${e.reason}`;
    case 'xp-removed': return `xp -${e.amount}`;
    case 'level-up': return `nível ${e.level}`;
    case 'streak-bonus': return `sequência ${e.streak} +${e.xp}`;
    case 'free-meal': return 'refeição livre';
    case 'water-goal': return `água +${e.xp}`;
    case 'birthday': return `aniversário ${e.name}`;
    case 'record': return `recorde ${e.name} ${e.reps}x${e.weight} ${e.records.join('+')} ${e.e1rm ?? '-'}${e.time ? ' tempo' : ''}`;
    case 'achievement': return `conquista ${e.name}`;
    case 'challenge': return `desafio ${e.title}: ${e.goal} +${e.xp}`;
  }
}

function cardText(c: TodayCard): string {
  switch (c.kind) {
    case 'workout': return [`treino ${c.dayKey} ${c.title}`, c.focus || '-', `${c.exercises} exercícios`, c.optional && 'opcional', c.doneToday && 'feito', c.rotation && `${c.rotation.letter} ${c.rotation.done}/${c.rotation.total}`, c.movedFrom && `veio de ${c.movedFrom}`].filter(Boolean).join(' | ');
    case 'rest': return ['descanso', c.next ? `${c.next.dayKey} ${c.next.title} em ${c.next.inDays}` : '-', c.movedTo && `foi para ${c.movedTo}`, c.rotation && `volta ${c.rotation.letter}`].filter(Boolean).join(' | ');
    default: return c.kind;
  }
}

function home(data: AppData, now: Date): string[] {
  const p = progressCard(data, now), water = waterCard(data, now), next = nextWorkoutAfterToday(data, now), plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  return [
    cardText(todayCard(data, now, null)), next ? `${next.title}, ${next.when}` : '-',
    `sequência ${p.streak} maior ${p.longestStreak} semana ${p.weekDone}/${p.weekTarget} refeição ${p.freeMealUnlocked ? 'sim' : p.freeMealMissing} treinos ${p.totalWorkouts} nível ${p.level.level} ${p.level.xpIntoLevel}/${p.level.xpToNext}`,
    water ? `água ${water.ml}/${water.target} ${water.percent}%` : '-',
    ...weekStrip(data, now).map(d => [d.date, d.dayKey, d.trained && 'treinou', d.today && 'hoje', d.future && 'depois', d.planned && 'treino', d.note && `nota ${d.note.reason}`, d.moved, ...d.extras].filter(Boolean).join(' ')),
    `remarcar para: ${plan ? moveTargets(data, plan, toDateKey(now)).map(t => (t.free ? t.date.slice(8) : `${t.date.slice(8)} ${t.why}`)).join(', ') : '-'}`
  ];
}

function rotationText(plan: Plan, data: AppData, today: DateKey): string {
  const r = rotationState(plan, data.workouts, today);
  if (!r) return `${plan.id} -`;
  return [
    `${plan.id} ${r.slots.map(s => (s === 'rest' ? '·' : rotationLetter(plan, s))).join('')}`, r.order.map(k => rotationTitle(plan, k)).join(', '), `próximo ${r.next} no lugar ${r.nextIndex}, ${r.done}/${r.total}`,
    `último ${r.last ?? '-'}`, `descanso ${r.restDays} até ${r.restUntil ?? '-'}${r.restToday ? ' hoje' : ''}`, `folga ${longestRestRun(plan)} meta ${plan.rotation!.perWeek}`
  ].join(' | ');
}

function character(data: AppData, now: Date): string[] {
  const v = rpgView(data, now), party = pendingCelebration(v);
  return [
    ...v.stages.map(s => [
      `${s.cls.id} ${s.xp} nível ${s.level.level} ${s.level.xpIntoLevel}/${s.level.xpToNext}${s.level.capped ? ' teto' : ''}`, `desde ${s.startedOn ?? '-'}`,
      ...(s.mission ? [`${s.mission.label}: ${s.mission.progress}/${s.mission.goal} ${s.mission.unit}${s.mission.done ? ' feita' : ''}`] : [])
    ].join(' | ')),
    `base ${v.baseLevel} guardado ${v.banked}`, `escolhas ${v.options.map(o => `${o.cls.id} ${Math.round(o.affinity * 10_000)} nível ${o.startLevel}`).join(', ') || '-'}`, v.nextHint ?? '-',
    v.stats.map(s => `${s.id} ${s.base}+${s.bonus}=${s.total}`).join(', '), `pontos ${v.points.earned} usados ${v.points.spent} livres ${v.points.free}`,
    `meta ${v.history.target} dias ${v.history.trainingDays} semanas boas ${v.history.goodWeeks}`, party ? `comemorar ${party.kind} ${party.level}` : '-'
  ];
}

/** Executa o roteiro sobre uma cópia dos dados. Nada é gravado. */
export function runRewards(full: AppData, ask: RewardAsk): RewardAnswer {
  let now = new Date(ask.now), data = full;
  const { from } = ask;
  if (from) {
    const early = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => k < from));
    const g = full.gamification;
    data = { ...full, workouts: full.workouts.filter(w => w.date < from), checkins: early(full.checkins), gamification: { ...g, checkinXP: early(g.checkinXP) } };
  }
  const passos: string[] = [];
  for (const [what, ...args] of ask.actions) {
    const n = (i: number) => args[i] as number, text = (i: number) => args[i] as string, workout = () => full.workouts.find(w => w.id === args[0])!;
    const rotation = (edit: (p: Plan) => Plan): actions.ActionResult => {
      const plan = data.plans[data.activePlanId ?? ''];
      if (!plan) return { data, events: [] };
      const next = edit(plan);
      return { data: next === plan ? data : { ...data, plans: { ...data.plans, [plan.id]: next } }, events: [] };
    };
    const act = (): actions.ActionResult => {
      switch (what) {
        case 'em': now = new Date(text(0)); return { data, events: [] };
        case 'salvar': { const w = workout(); return actions.recordWorkout(data, w, { dayKey: w.dayKey!, full: args[1] as boolean, backdated: args[2] === true }, now); }
        case 'presenca': return actions.toggleCheckin(data, (args[0] as DayKey | null), now);
        case 'agua': return actions.addWater(data, n(0), now);
        case 'pesar': return actions.logWeight(data, n(0), text(1), now);
        case 'apagar pesagem': return actions.removeWeighIn(data, text(0), now);
        case 'apagar treino': return actions.deleteWorkout(data, text(0), now);
        case 'devolver treino': return actions.restoreWorkout(data, workout(), now);
        case 'mudar data': return actions.moveWorkoutDate(data, text(0), text(1), now);
        case 'remarcar': return moveWorkout(data, text(0), text(1), now);
        case 'desfazer': return undoMove(data, text(0), now);
        case 'falta': return actions.setDayNote(data, text(0), args[1] ? { reason: args[1] as DayNoteReason } : null, now);
        case 'a mais': return setDateExtras(data, text(0), data.activePlanId!, args[1] as DayKey[], now);
        case 'abrir': return actions.dailyCheck(data, now);
        case 'salto': return actions.markBigWeightJump(data);
        case 'plano': return actions.setActivePlan(data, text(0), now);
        case 'rpg': return setRpgEnabled(data, args[0] as boolean, now);
        case 'classe': return chooseRpgClass(data, text(0), now);
        case 'ponto': return allocateRpgPoint(data, text(0) as StatId, n(1) as 1 | -1, now);
        case 'comemorar': return markRpgCelebrated(data, now);
        case 'proximo': return rotation(p => setNextSlot(p, n(0), now));
        case 'recomecar': return rotation(p => restartRotation(p, now));
        case 'mover lugar': return rotation(p => moveSlot(p, n(0), n(1) as 1 | -1));
        case 'por lugar': return rotation(p => addSlot(p, text(0) as RotationSlot));
        case 'tirar lugar': return rotation(p => removeSlot(p, n(0)));
        case 'por semana': return rotation(p => setRotationPerWeek(p, n(0)));
        default: throw new Error(`ação "${what}"`);
      }
    };
    const result = act(), changed = result.data !== data, unlocked = changed ? unlockAchievements(result.data, now) : result;
    data = unlocked.data;
    if (what !== 'em') passos.push(`${what}: ${[...result.events, ...(changed ? unlocked.events : [])].map(eventText).join('; ') || (changed ? 'feito' : 'nada')}`);
  }
  const g = data.gamification, today = toDateKey(now), { weightGoal } = data.profile;
  return {
    passos,
    saldo: [
      `xp ${g.totalXP} base ${g.baseXP} maior ${g.longestStreak}${g.bigWeightJump ? ' salto' : ''}`, `presença ${pairs(g.checkinXP, r => `${r.amount}${r.full ? '' : ' meio'}`)}`, `água ${pairs(g.waterBonus, String)}`,
      `sequência ${pairs(g.streakBonuses, String)}`, `desafios ${pairs(g.challengeBonus, String)}`, `refeições ${keys(g.freeMealRewards).join(', ') || '-'}`, `aniversários ${keys(g.birthdayGreeted).join(', ') || '-'}`,
      `noites ${keys(g.nightCheckins).join(', ') || '-'}`, `conquistas ${pairs(g.achievements, String)}`
    ],
    dados: [
      `treinos ${data.workouts.map(w => `${w.id} ${w.date}${w.deload ? ' leve' : ''}`).join(', ') || '-'}`, `inícios ${data.workouts.map(w => w.startedAt ?? '-').join(', ') || '-'}`, `presenças ${pairs(data.checkins, c => c.dayKey ?? '-')}`, `remarcados ${pairs(data.moves, m => `${m.planId} ${m.day ?? '-'} ${m.from ?? m.to ?? '-'}`)}`,
      `faltas ${pairs(data.dayNotes, d => d.reason)}`, `a mais ${pairs(data.extraDays, x => `${x.planId} ${x.days.join('+')}`)}`, `água ${pairs(data.water, String)}`,
      `peso ${data.profile.weightKg ?? '-'}: ${data.profile.weighIns.map(w => `${w.date} ${w.weight}`).join(', ') || '-'}`, `marcos ${pairs(weightGoal?.checkpoints as Record<string, string> | undefined, String)}`
    ],
    inicio: home(data, now),
    rotacao: Object.values(data.plans).map(p => rotationText(p, data, today)),
    conquistas: achievementList(data, now).map(a => `${a.id} ${Math.floor(a.current)}/${a.target} ${a.unlockedAt ?? '-'}`),
    catalogo: achievementList(data, now).map(a => `${a.name}: ${a.desc}`),
    desafios: [...currentChallenges(data, now).map(c => `${c.key} ${c.title}: ${c.goal} ${c.current}/${c.target}${c.done ? ' feito' : ''}`), `faltam ${daysLeftInMonth(now)} dias`],
    personagem: character(data, now)
  };
}

/** Quantos dias de treino são refeitos no relatório. */
const REPLAY_DAYS = 12;

/** O que se pergunta com os dados de verdade: como está hoje; os últimos dias refeitos; e o modo RPG ligado. */
export function usualRewards(data: AppData, now: Date): RewardAsk[] {
  const base = now.getTime(), today = toDateKey(now);
  const days = [...new Set(data.workouts.filter(w => w.dayKey && w.date <= today).map(w => w.date))].slice(-REPLAY_DAYS), from = days[0];
  const redo: RewardAction[] = !from ? [] : data.workouts.filter(w => w.date >= from && w.date <= today && w.dayKey).flatMap((w): RewardAction[] => [
    ['em', w.endedAt ?? new Date(fromDateKey(w.date).getTime() + 6 * 3_600_000).toISOString()], ['salvar', w.id, !w.skipped?.length]
  ]);
  const last = data.workouts.at(-1);
  return [
    { now: base, actions: [] }, { now: base, actions: [['rpg', true], ['agua', 250], ['presenca', null], ['presenca', null], ...(last ? [['apagar treino', last.id], ['devolver treino', last.id]] as const : [])] },
    ...(from ? [{ now: base, from, actions: [...redo, ['em', now.toISOString()] as const] }] : [])
  ];
}
