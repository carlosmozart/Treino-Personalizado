// KT05: o que os quilos de um exercício querem dizer e como uma intenção ("mais difícil", "mais
// leve") vira um peso que o equipamento tem. No assistido os quilos são ajuda: tirar é evoluir. É a
// única conta de direção do app; progressão, dia leve, aquecimento, drop-set, back-off, resumo e
// recordes passam por aqui, e os textos saem do peso final, não do pedido.
import { isAssisted } from './assisted';
import { snapStack } from './stack';
import type { ExerciseMode } from './model';
import { normalizeExerciseName } from './text';

export type LoadKind = 'externa' | 'assistencia' | 'lastro' | 'corpo';

/**
 * M30: exercício feito só com o peso do corpo, pelo nome. Máquinas e polias de mesmo nome ficam de
 * fora ("Abdominal Crunch (Máquina)", "Mesa Flexora"), e carga zero sozinha não basta: um exercício
 * de máquina sem a carga anotada não deve ganhar repetições.
 */
export function isBodyweight(name: string): boolean {
  const n = normalizeExerciseName(name);
  if (/maquina|polia|cabo|halter|barra\)|anilha|mesa|cadeira|leg press|smith/.test(n) && !/barra fixa/.test(n)) return false;
  return /flexao de braco|barra fixa|pull-?up|chin-?up|paralela|mergulho|dips|abdominal|prancha|burpee|polichinelo|afundo|agachamento (livre )?sem peso|peso do corpo|elevacao pelvica|roda abdominal|ponte|super-?homem|remada invertida/.test(n);
}

/** O que `weight` quer dizer neste exercício. */
export function loadKind(name: string, weight: number): LoadKind {
  if (isAssisted(name)) return weight > 0 ? 'assistencia' : 'corpo';
  if (isBodyweight(name)) return weight > 0 ? 'lastro' : 'corpo';
  return 'externa';
}

const roundKg = (n: number) => Math.round(n * 100) / 100;
const kg = (n: number) => `${String(roundKg(n)).replace('.', ',')} kg`;

/** "40 kg" ou, no assistido, "25 kg de ajuda". */
export const loadText = (name: string, weight: number) => (loadKind(name, weight) === 'assistencia' ? `${kg(weight)} de ajuda` : kg(weight));

/** A primeira série vale mais que a segunda? Carga (no assistido, menos ajuda) e, no empate, repetições. */
export function outranks(a: { weight: number; reps: number }, b: { weight: number; reps: number }, assisted: boolean): boolean {
  if (a.weight !== b.weight) return assisted ? a.weight < b.weight : a.weight > b.weight;
  return a.reps > b.reps;
}

/** Quanto fica mais leve uma fração (0,1 = 10%): menos carga ou, no assistido, mais ajuda. */
export const easier = (name: string, weight: number, fraction: number) => weight * (isAssisted(name) ? 1 + fraction : 1 - fraction);

/** KT06: a mesma pergunta por tipo de série: por tempo decidem os segundos (`reps`), e a carga desempata. */
export function beats(a: { weight: number; reps: number }, b: { weight: number; reps: number }, entry: { name: string; mode: ExerciseMode }): boolean {
  if (entry.mode === 'time') return a.reps !== b.reps ? a.reps > b.reps : a.weight > b.weight;
  return outranks(a, b, isAssisted(entry.name));
}

/** "40 kg × 10", "30 s" ou "30 s com 10 kg". */
export function setText(entry: { name: string; mode: ExerciseMode }, s: { weight: number; reps: number }): string {
  if (entry.mode === 'time') return `${s.reps} s${s.weight > 0 ? ` com ${kg(s.weight)}` : ''}`;
  return `${loadText(entry.name, s.weight)} × ${s.reps}`;
}

export type Intent = 'mais' | 'menos' | 'igual';
export interface FittedLoad {
  weight: number;
  /** Peso final menos o de partida, com sinal: −5 no assistido é evoluir. */
  delta: number;
  /** A intenção pedia mudar e o equipamento não tem para onde ir. */
  limit: boolean;
}

/**
 * De `from`, com a intenção e o peso pedido, o peso que existe. Sem `stack` (pilha da máquina ou
 * halteres da pessoa) vale o pedido. Com ela: 'mais' é sempre o próximo degrau difícil; 'menos', o
 * degrau que chega ao pedido (ou o mais leve que houver); 'igual', o mais perto.
 */
export function fitLoad(name: string, from: number, target: number, intent: Intent, stack?: readonly number[]): FittedLoad {
  const done = (weight: number): FittedLoad => ({ weight, delta: roundKg(weight - from), limit: intent !== 'igual' && weight === from });
  if (!stack?.length) return done(roundKg(Math.max(0, target)));
  if (intent === 'igual') return done(snapStack(target, stack, 'near'));
  // no sentido em que os quilos andam: para cima ao carregar mais ou ao pedir mais ajuda
  const up = (intent === 'mais') !== isAssisted(name);
  const ahead = [...stack].sort((a, b) => (up ? a - b : b - a)).filter(w => (up ? w > from + 1e-9 : w < from - 1e-9));
  if (!ahead.length) return done(from);
  if (intent === 'mais') return done(ahead[0]!);
  return done(ahead.find(w => (up ? w >= target - 1e-9 : w <= target + 1e-9)) ?? ahead[ahead.length - 1]!);
}
