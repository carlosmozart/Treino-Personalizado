// M44: equilíbrio entre os levantamentos principais. Compara o melhor 1RM estimado dos últimos
// meses em pares que andam juntos (empurrar e puxar, agachar e levantar do chão, supino e
// desenvolvimento) com a proporção comum entre eles e aponta o lado mais fraco. Referência geral
// (a mesma ordem de grandeza dos níveis de força, V9); serve para orientar, não para cobrar.
import { addDays } from './dates';
import type { Workout } from './model';
import { bestE1rm } from './strength';
import { liftOf, type Lift } from './strength-levels';

export const LIFT_NAME: Record<Lift, string> = {
  supino: 'Supino reto', remada: 'Remada curvada', agachamento: 'Agachamento', terra: 'Levantamento terra', desenvolvimento: 'Desenvolvimento'
};

/** Pares: b ÷ a esperado. */
const PAIRS: { a: Lift; b: Lift; expected: number; weakA: string; weakB: string }[] = [
  { a: 'supino', b: 'remada', expected: 0.9, weakA: 'ao peito e ao tríceps', weakB: 'às costas' },
  { a: 'agachamento', b: 'terra', expected: 1.2, weakA: 'ao quadríceps', weakB: 'ao posterior e às costas' },
  { a: 'supino', b: 'desenvolvimento', expected: 0.65, weakA: 'ao peito', weakB: 'aos ombros' }
];
/** Diferença da proporção esperada a partir da qual vale apontar. */
const TOLERANCE = 0.15;
/** Quantos dias para trás contam. */
const WINDOW_DAYS = 120;

export interface LiftPair {
  a: Lift; b: Lift;
  aKg: number; bKg: number;
  /** b ÷ a feito e esperado. */
  ratio: number; expected: number;
  /** O lado abaixo do esperado (ou null, se está na faixa). */
  weaker: Lift | null;
  /** Quanto o lado fraco está abaixo do esperado, em %. */
  gap: number;
  text: string;
}

const kg = (n: number) => `${String(Math.round(n)).replace('.', ',')} kg`;

/** O melhor 1RM estimado de cada levantamento principal desde `since`. */
export function bestLifts(workouts: readonly Workout[], since: string): Partial<Record<Lift, number>> {
  const out: Partial<Record<Lift, number>> = {};
  for (const w of workouts) {
    if (w.date < since) continue;
    for (const e of w.entries) {
      const lift = liftOf(e.name);
      const best = lift ? bestE1rm(e)?.value : undefined;
      if (lift && best && best > (out[lift] ?? 0)) out[lift] = best;
    }
  }
  return out;
}

export function liftBalance(workouts: readonly Workout[], today: string): LiftPair[] {
  const best = bestLifts(workouts, addDays(today, -WINDOW_DAYS));
  const out: LiftPair[] = [];
  for (const p of PAIRS) {
    const aKg = best[p.a], bKg = best[p.b];
    if (!aKg || !bKg) continue;
    const ratio = bKg / aKg;
    const off = ratio / p.expected - 1;
    const weaker = off < -TOLERANCE ? p.b : off > TOLERANCE ? p.a : null;
    // quanto falta ao lado fraco para a proporção comum
    const gap = weaker === p.b ? Math.round((1 - ratio / p.expected) * 100) : weaker === p.a ? Math.round((1 - p.expected / ratio) * 100) : 0;
    const text = weaker === null
      ? `Na proporção comum (${LIFT_NAME[p.b].toLowerCase()} perto de ${Math.round(p.expected * 100)}% do ${LIFT_NAME[p.a].toLowerCase()}).`
      : weaker === p.b
        ? `${LIFT_NAME[p.b]} uns ${gap}% abaixo do comum para o seu ${LIFT_NAME[p.a].toLowerCase()} (${kg(aKg)}): vale dar atenção ${p.weakB}.`
        : `${LIFT_NAME[p.a]} uns ${gap}% abaixo do comum para o seu ${LIFT_NAME[p.b].toLowerCase()} (${kg(bKg)}): vale dar atenção ${p.weakA}.`;
    out.push({ a: p.a, b: p.b, aKg, bKg, ratio, expected: p.expected, weaker, gap, text });
  }
  return out;
}
