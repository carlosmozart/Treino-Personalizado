// Séries novas da 3.43.0 (ideias do openGym 1.4.7, só a ideia):
// - Y40: uma série principal (pesada) e as outras "back-off", numa porcentagem dela, com as próprias
//   repetições e numa carga que dá para montar. Só a principal decide a progressão.
// - Y41: até a falha em nenhuma série, só na última, em todas ou nas que a pessoa escolher.
// - Y42: segurar cada repetição alguns segundos (reabilitação e controle).
import type { PlanExercise } from './model';
import type { SessionSet } from './session-types';
import type { WarmupConfig } from './warmup';
import { isAssisted } from './assisted';
import { easier } from './load';
import { snapStack } from './stack';

export type Backoff = NonNullable<PlanExercise['backoff']>;
export type FailurePlan = NonNullable<PlanExercise['toFailure']>;

export const BACKOFF_MIN = 50;
export const BACKOFF_MAX = 95;
export const BACKOFF_DEFAULT = 85;
export const REP_HOLD_MAX = 30;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Y40: a carga do back-off: `percent` da principal, no peso mais perto que dá para montar (barra +
 * pares de anilhas, pino da pilha ou o passo do halter), nunca acima da principal. No assistido, os
 * mesmos pontos a mais de ajuda (75% da principal = 25% a mais), nunca abaixo dela.
 */
export function backoffWeight(top: number, percent: number, config: Pick<WarmupConfig, 'bar' | 'step'>, stack?: readonly number[], name = ''): number {
  if (!(top > 0)) return top;
  if (isAssisted(name)) {
    const help = easier(name, top, 1 - percent / 100);
    return Math.max(top, stack?.length ? snapStack(help, stack, 'near') : round2(Math.round(help / config.step) * config.step));
  }
  const target = (top * percent) / 100;
  if (stack?.length) return Math.min(top, snapStack(target, stack, 'near'));
  const { bar, step } = config;
  const st = bar === null && top < 20 ? 0.5 : step;
  const base = bar ?? 0;
  if (target <= base) return Math.min(top, base);
  return Math.min(top, round2(base + Math.round((target - base) / st) * st));
}

/**
 * Y40: a primeira série de trabalho fica como está (a principal); as outras normais (sem drop-set ou
 * rest-pause) viram back-off: a carga na porcentagem e as repetições do back-off (ou as mesmas).
 */
export function applyBackoff(sets: SessionSet[], backoff: Backoff | undefined, config: Pick<WarmupConfig, 'bar' | 'step'>, stack?: readonly number[], name = ''): SessionSet[] {
  if (!backoff) return sets;
  const first = sets.findIndex(s => s.kind === 'work');
  if (first < 0) return sets;
  const top = sets[first]!;
  const weight = backoffWeight(top.weight, backoff.percent, config, stack, name);
  return sets.map((s, i) => (i > first && s.kind === 'work' && !s.technique
    ? { ...s, weight, reps: backoff.reps ?? s.reps, backoff: true as const }
    : s));
}

/** Y40: "1 × 5 + 2 × 8 a 85%" (ou "a 85%" com as mesmas repetições). */
export function backoffText(sets: number, reps: string, backoff: Backoff): string {
  const rest = sets - 1;
  return `1 × ${reps} + ${rest} × ${backoff.reps ?? reps} a ${backoff.percent}%`;
}

/** Y41: as posições (1, 2, 3…) das séries normais que vão até a falha, entre `count`. */
export function failurePositions(plan: FailurePlan | undefined, count: number): number[] {
  if (!plan || count < 1) return [];
  if (plan === true) return [count];
  if (plan === 'all') return Array.from({ length: count }, (_, i) => i + 1);
  return [...new Set(plan)].filter(n => n >= 1 && n <= count).sort((a, b) => a - b);
}

/**
 * Y34/Y41: marca as séries de trabalho normais (sem técnica, sem back-off na conta à parte) que o plano
 * leva até a falha. `true` é a última, `'all'` todas, uma lista as escolhidas (1 = a primeira).
 */
export function markFailures(sets: SessionSet[], plan: FailurePlan | undefined): SessionSet[] {
  if (!plan) return sets;
  const plain = sets.map((s, i) => ({ s, i })).filter(x => x.s.kind === 'work' && !x.s.technique);
  const picked = new Set(failurePositions(plan, plain.length).map(n => plain[n - 1]!.i));
  return picked.size ? sets.map((s, i) => (picked.has(i) ? { ...s, failure: true as const, amrap: true as const } : s)) : sets;
}

/** Y41: o texto do plano: "última até a falha", "todas até a falha", "séries 1 e 3 até a falha". */
export function failureText(plan: FailurePlan | undefined, count: number): string {
  if (!plan) return '';
  if (plan === true) return 'última até a falha';
  if (plan === 'all') return 'todas até a falha';
  const ns = failurePositions(plan, count);
  if (!ns.length) return '';
  if (ns.length === count) return 'todas até a falha';
  if (ns.length === 1) return ns[0] === count ? 'última até a falha' : `série ${ns[0]} até a falha`;
  return `séries ${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]} até a falha`;
}

/** Y41: o que o plano guarda: a lista vira `true` (só a última) ou `'all'` quando é isso. */
export function normalizeFailure(plan: FailurePlan | undefined, count: number): FailurePlan | undefined {
  if (!plan || plan === true || plan === 'all') return plan;
  const ns = failurePositions(plan, count);
  if (!ns.length) return undefined;
  if (ns.length === count && count > 1) return 'all';
  if (ns.length === 1 && ns[0] === count) return true;
  return ns;
}

/** Y42: "segurar 5 s" para a linha do plano e o treino. */
export const repHoldText = (seconds: number | undefined) => (seconds ? `segurar ${seconds} s` : '');

/** Y42: a pausa entre uma repetição segurada e a próxima ("prepare"), em segundos. */
export const REP_HOLD_GAP = 2;

/**
 * Y42: em que ponto do guia estamos, `elapsed` segundos depois de começar: cada repetição é
 * "prepare" (REP_HOLD_GAP s) e depois "segure" (`hold` s). Depois da última, `done`.
 */
export function repHoldPhase(elapsed: number, reps: number, hold: number): { rep: number; phase: 'prepare' | 'hold' | 'done'; left: number } {
  const cycle = REP_HOLD_GAP + hold;
  if (reps < 1 || elapsed >= reps * cycle) return { rep: reps, phase: 'done', left: 0 };
  const rep = Math.floor(elapsed / cycle) + 1;
  const into = elapsed - (rep - 1) * cycle;
  return into < REP_HOLD_GAP
    ? { rep, phase: 'prepare', left: Math.ceil(REP_HOLD_GAP - into) }
    : { rep, phase: 'hold', left: Math.ceil(cycle - into) };
}
