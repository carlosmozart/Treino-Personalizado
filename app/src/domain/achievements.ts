// Conquistas e meta de peso: progresso calculado e desbloqueio depois de cada ação.
import { ACHIEVEMENTS } from '../data/achievements';
import type { ActionResult } from './actions';
import { toDateKey, type DateKey } from './dates';
import { computeTotalXP, type AppData } from './model';
import { awardChallenges, CHALLENGE_XP } from './challenges';
import { levelInfo } from './gamification';
import type { RewardEvent } from './rewards';
import { key, touch } from './sync';
import { rpgOf } from './rpg';

export interface AchievementView {
  id: string;
  name: string;
  desc: string;
  target: number;
  current: number;
  /** Data do desbloqueio; null se ainda não. */
  unlockedAt: DateKey | null;
}

/** As do modo RPG só aparecem com o modo ligado, ou se já foram ganhas. */
const visible = (data: AppData) => ACHIEVEMENTS.filter(a => !a.rpg || rpgOf(data).enabled || data.gamification.achievements[a.id]);

export function achievementList(data: AppData, now = new Date()): AchievementView[] {
  return visible(data).map(a => ({
    id: a.id, name: a.name, desc: a.desc, target: a.target,
    current: Math.min(a.target, a.current(data, now)), unlockedAt: data.gamification.achievements[a.id] ?? null
  }));
}

/** Desbloqueia o que foi atingido; devolve os mesmos dados quando nada muda. */
export function unlockAchievements(input: AppData, now: Date): ActionResult {
  // V7: desafios do mês cumpridos dão XP uma vez (antes das conquistas, que contam com eles)
  const awarded = awardChallenges(input, now);
  const data = awarded.done.length
    ? { ...awarded.data, gamification: { ...awarded.data.gamification, totalXP: computeTotalXP(awarded.data.gamification) } }
    : input;
  const challengeEvents: RewardEvent[] = awarded.done.map(c => ({ kind: 'challenge', title: c.title, goal: c.goal, xp: CHALLENGE_XP }));
  // o XP do desafio também pode subir de nível
  const { level } = levelInfo(data.gamification.totalXP);
  if (awarded.done.length && level > levelInfo(input.gamification.totalXP).level) challengeEvents.push({ kind: 'level-up', level });
  const reached = ACHIEVEMENTS.filter(a => !data.gamification.achievements[a.id] && (!a.rpg || rpgOf(data).enabled) && a.current(data, now) >= a.target);
  if (!reached.length) return { data, events: challengeEvents };
  const today = toDateKey(now);
  const achievements = { ...data.gamification.achievements };
  for (const a of reached) achievements[a.id] = today;
  return {
    data: { ...data, gamification: { ...data.gamification, achievements } },
    events: [...challengeEvents, ...reached.map(a => ({ kind: 'achievement' as const, name: a.name }))]
  };
}

/** Começa uma meta de peso nova a partir do peso atual. */
export function startWeightGoal(data: AppData, targetWeight: number, now: Date): ActionResult {
  const p = data.profile;
  const current = p.weighIns[p.weighIns.length - 1]?.weight ?? p.weightKg;
  if (!current || !(targetWeight > 0)) return { data, events: [] };
  const draft: AppData = {
    ...data,
    profile: { ...p, targetWeightKg: targetWeight, weightGoal: { startWeight: current, targetWeight, startedAt: toDateKey(now), checkpoints: {} } },
    sync: { changed: { ...data.sync.changed }, deleted: { ...data.sync.deleted } }
  };
  touch(draft, key.profile, now);
  return { data: draft, events: [] };
}
