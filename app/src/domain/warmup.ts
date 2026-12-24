// V8: aquecimento automático nos exercícios compostos (desligado por padrão, Perfil → Treino).
// Rampa a partir da carga de trabalho: barra × 10 (só na barra livre), 40% × 8, 60% × 5 e 80% × 3
// (ou os passos escolhidos no Perfil, Y7),
// arredondada ao que dá para montar (anilhas aos pares na barra; 2,5 kg nas máquinas e halteres).
import type { Settings } from './model';
import { barFor, DEFAULT_PLATES, isBarbell } from './plates';
import { snapStack } from './stack';
import { normalizeExerciseName } from './text';

/**
 * Como montar a rampa de um exercício: barra (kg) quando é barra livre, o passo de carga e (Y7) os
 * passos escolhidos no Perfil, guardados no treino para a rampa acompanhar a carga do dia.
 */
export interface WarmupConfig { bar: number | null; step: number; ramp?: WarmupRampStep[] }

export interface WarmupRampStep { pct: number; reps: number }

/** V8: a rampa de sempre. */
export const DEFAULT_RAMP: readonly WarmupRampStep[] = [{ pct: 40, reps: 8 }, { pct: 60, reps: 5 }, { pct: 80, reps: 3 }];
export const MAX_RAMP_STEPS = 5;

/** Y7: passos válidos (de 10% a 95%, 1 a 20 reps), em ordem crescente e sem repetir a porcentagem. */
export function cleanRamp(steps: readonly { pct: number; reps: number }[] | undefined): WarmupRampStep[] | null {
  if (!steps?.length) return null;
  const seen = new Set<number>();
  const out = steps
    .map(s => ({ pct: Math.round(s.pct), reps: Math.round(s.reps) }))
    .filter(s => s.pct >= 10 && s.pct <= 95 && s.reps >= 1 && s.reps <= 20 && !seen.has(s.pct) && seen.add(s.pct))
    .sort((a, b) => a.pct - b.pct)
    .slice(0, MAX_RAMP_STEPS);
  return out.length ? out : null;
}

/** "40% × 8, 60% × 5, 80% × 3" */
export const rampText = (steps: readonly WarmupRampStep[]) => steps.map(s => `${s.pct}% × ${s.reps}`).join(', ');

export interface WarmupStep { reps: number; weight: number }

/** Exercícios que puxam vários grupos de uma vez, onde a rampa faz sentido. */
const COMPOUND = /supino|agachamento|levantamento terra|\bterra\b|remada|desenvolvimento|leg press|\bhack\b|stiff|afundo|bulgaro|passada|avanco|elevacao pelvica|hip thrust/;
/** Isoladores que carregam essas palavras ("remada alta" é ombro, mas pesado; fica). */
const NOT_COMPOUND = /rosca|triceps|extensora|flexora|elevacao lateral|crucifixo|panturrilha|abdominal/;

export function isCompound(name: string): boolean {
  const n = normalizeExerciseName(name);
  return COMPOUND.test(n) && !NOT_COMPOUND.test(n);
}

/** Carga abaixo disso não pede rampa (fora da barra livre). */
const MIN_TOP = 20;

export function warmupConfig(name: string, settings: Pick<Settings, 'barWeight' | 'plates' | 'barWeights' | 'exerciseBars' | 'warmupRamp'>): WarmupConfig {
  const custom = cleanRamp(settings.warmupRamp);
  const own = custom ? { ramp: custom } : {};
  if (!isBarbell(name)) return { bar: null, step: 2.5, ...own };
  const plates = (settings.plates?.length ? settings.plates : DEFAULT_PLATES).filter(p => p > 0);
  const smallest = plates.length ? Math.min(...plates) : 1.25;
  // T7: a barra do exercício (W, hexagonal…)
  return { bar: barFor(name, settings), step: Math.round(smallest * 2 * 100) / 100, ...own };
}

/**
 * As séries de aquecimento até a carga `top`. Na barra, a carga fica em barra + pares de anilhas
 * (arredonda para baixo: o aquecimento nunca passa do planejado). Passos repetidos ou que chegam
 * na carga de trabalho somem.
 */
export function warmupRamp(top: number, config: WarmupConfig, stack?: readonly number[]): WarmupStep[] {
  const { bar, step } = config;
  if (!(top > 0) || (bar === null && top < MIN_TOP) || (bar !== null && top <= bar)) return [];
  const round = (kg: number) => {
    // KT05: na máquina ou com os halteres da pessoa, um peso que existe
    if (stack?.length) return snapStack(kg, stack, 'near');
    if (bar === null) return Math.round(kg / step) * step;
    return bar + Math.max(0, Math.floor((kg - bar) / step + 1e-9)) * step;
  };
  const out: WarmupStep[] = bar !== null ? [{ reps: 10, weight: bar }] : [];
  for (const { pct, reps } of config.ramp ?? DEFAULT_RAMP) {
    const weight = Math.round(round(top * pct / 100) * 100) / 100;
    const prev = out[out.length - 1]?.weight ?? 0;
    if (weight > prev && weight < top && weight > 0) out.push({ reps, weight });
  }
  return out;
}
