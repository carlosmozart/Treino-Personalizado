// V18: o plano como vai para o papel: cada treino com os exercícios, a prescrição e a dica. Puro,
// para testar; o desenho em páginas fica em plan-pdf.ts.
import { backoffText, failureText, repHoldText } from '../../domain/set-schemes';
import { DAY_KEYS, type DayKey } from '../../domain/ai-plan';
import { DAY_FULL_NAMES, type Plan, type PlanExercise } from '../../domain/model';
import { uses531 } from '../../domain/wendler';
import { rotationOrder, rotationTitle } from '../../domain/rotation';
import { illustrationIdFor } from '../../data/illustrations';
import { dayTitle, formatNumber } from '../../ui/format';

export interface PrintRow { name: string; detail: string; tip: string; illustration: string | null }
export interface PrintDay { key: DayKey; title: string; subtitle: string; note: string; rows: PrintRow[] }

const kg = (n: number) => `${formatNumber(n)} kg`;

/** "4 × 8–12 · 60 kg · descanso 90 s". */
export function prescription(ex: PlanExercise): string {
  const parts: string[] = [];
  if (ex.mode === 'cardio') {
    parts.push(`${formatNumber(ex.minutes)} min`);
    if (ex.km > 0) parts.push(`${formatNumber(ex.km)} km`);
  } else if (ex.mode === 'time') {
    parts.push(`${ex.sets} × ${ex.seconds ?? 30} s`);
    if (ex.weight > 0) parts.push(kg(ex.weight));
  } else {
    const range = ex.repMin && ex.repMax && ex.repMin !== ex.repMax ? `${ex.repMin}–${ex.repMax}` : String(ex.reps);
    // Y40: a principal e o back-off
    parts.push(ex.backoff && ex.sets > 1 && !uses531(ex) ? backoffText(ex.sets, range, ex.backoff) : `${ex.sets} × ${range}`);
    if (ex.tm) parts.push(`5/3/1, TM ${kg(ex.tm)}`);
    else if (ex.wendler) parts.push('5/3/1, TM a definir');
    else if (ex.weight > 0) parts.push(kg(ex.weight));
    if (ex.toFailure && !uses531(ex)) parts.push(failureText(ex.toFailure, ex.sets));
    if (ex.repHold) parts.push(repHoldText(ex.repHold));
  }
  if (ex.mode !== 'cardio' && ex.restSeconds) parts.push(`descanso ${ex.restSeconds} s`);
  if (ex.superset) parts.push('superset com o vizinho');
  if (ex.optional) parts.push('opcional');
  return parts.join(' · ');
}

const titleOf = (plan: Plan, k: DayKey) => {
  if (plan.rotation) return rotationTitle(plan, k);
  const t = dayTitle(plan.days[k], k).title;
  return t.toLowerCase().startsWith(DAY_FULL_NAMES[k].toLowerCase()) ? t : `${DAY_FULL_NAMES[k]}: ${t}`;
};

/** Os treinos na ordem do plano (a da rotação, ou de segunda a domingo), só os que têm exercício. */
export function planPrintDays(plan: Plan): PrintDay[] {
  const keys = plan.rotation ? rotationOrder(plan) : DAY_KEYS;
  return keys.filter(k => plan.days[k].exercises.length > 0).map(k => {
    const day = plan.days[k];
    const second = day.second && plan.days[day.second]?.exercises.length ? titleOf(plan, day.second) : '';
    const subtitle = [day.focus.trim(), dayTitle(day, k).optional && !plan.rotation ? 'opcional' : '', second ? `depois, no mesmo dia: ${second}` : '']
      .filter(Boolean).join(' · ');
    return {
      key: k, title: titleOf(plan, k), subtitle, note: day.note?.trim() ?? '',
      rows: day.exercises.map(ex => ({ name: ex.name, detail: prescription(ex), tip: ex.tip?.trim() ?? '', illustration: illustrationIdFor(ex.name) }))
    };
  });
}
