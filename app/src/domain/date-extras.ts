// Y49: mais de um treino numa data (hoje ou uma que ainda vem): pernas de manhã e corrida à noite
// só naquele dia. Além do segundo treino fixo do dia (Y37), que vale toda semana. Os treinos a mais
// ficam na faixa da semana, no Início daquele dia e no lembrete.
import { DAY_KEYS, type DayKey } from './ai-plan';
import { toDateKey, type DateKey } from './dates';
import { DAY_FULL_NAMES, type AppData, type Plan } from './model';
import type { ActionResult } from './actions';
import { key, tombstone, touch } from './sync';
import { rotationTitle } from './rotation';

/** Quantos treinos a mais numa data, no máximo. */
export const MAX_DATE_EXTRAS = 3;

/** Os treinos do plano (com exercícios) que dá para pôr a mais numa data, na ordem do plano. */
export function extraChoices(plan: Plan): DayKey[] {
  const keys = plan.rotation ? [...new Set(plan.rotation.order.filter((k): k is DayKey => (DAY_KEYS as readonly string[]).includes(k)))] : DAY_KEYS;
  return keys.filter(k => plan.days[k]?.exercises.some(e => e.name.trim()));
}

/** Os treinos a mais do plano `planId` na data (só os que ainda existem com exercícios). */
export function extrasOn(data: Pick<AppData, 'extraDays' | 'plans'>, planId: string | null | undefined, date: DateKey): DayKey[] {
  const extra = data.extraDays?.[date];
  const plan = planId ? data.plans[planId] : undefined;
  if (!extra || !plan || extra.planId !== plan.id) return [];
  return extra.days.filter(k => plan.days[k]?.exercises.some(e => e.name.trim()));
}

/**
 * O nome de um treino do plano para a faixa, o Início e o lembrete. O dia da semana do começo do
 * nome ("Quarta: B: Costas") sai: numa data a mais ele confunde.
 */
export function extraTitle(plan: Plan, k: DayKey): string {
  if (plan.rotation) return rotationTitle(plan, k);
  const day = plan.days[k];
  const name = day.name.replace(/\s*\(opcional\)\s*$/i, '').trim();
  const days = Object.values(DAY_FULL_NAMES).join('|');
  return name.replace(new RegExp(`^(?:${days})(?:-feira)?\\s*[:·-]\\s*`, 'i'), '').trim() || name || day.focus || DAY_FULL_NAMES[k];
}

/**
 * Marca os treinos a mais de uma data (hoje ou futura), até MAX_DATE_EXTRAS. Lista vazia tira a
 * marca. Data que já passou, ou plano que não existe: nada muda.
 */
export function setDateExtras(data: AppData, date: DateKey, planId: string, days: readonly DayKey[], now: Date): ActionResult {
  const plan = data.plans[planId];
  if (!plan || date < toDateKey(now)) return { data, events: [] };
  const allowed = new Set(extraChoices(plan));
  const clean = [...new Set(days)].filter(k => allowed.has(k)).slice(0, MAX_DATE_EXTRAS);
  const before = data.extraDays?.[date];
  if (!clean.length && !before) return { data, events: [] };
  const extraDays = { ...(data.extraDays ?? {}) };
  const draft: AppData = { ...data, sync: { changed: { ...data.sync.changed }, deleted: { ...data.sync.deleted } } };
  if (clean.length) {
    extraDays[date] = { planId, days: clean };
    touch(draft, key.extra(date), now);
  } else {
    delete extraDays[date];
    tombstone(draft, key.extra(date), now);
  }
  if (Object.keys(extraDays).length) draft.extraDays = extraDays; else delete draft.extraDays;
  return { data: draft, events: [] };
}
