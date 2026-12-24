export const MET_STRENGTH_DEFAULT = 5.0;
export const MET_CARDIO_DEFAULT = 6.0;

export interface LoggedSet {
  reps: number;
  weight: number;
}

export type CardioKind = 'corrida' | 'caminhada' | 'esteira' | 'bicicleta' | 'spinning' | 'eliptico' | 'escada' | 'remo' | 'corda' | 'outro';

/** A modalidade pelo nome do exercício. */
export function cardioKind(name: string): CardioKind {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/spinning|\bspin\b/.test(n)) return 'spinning';
  if (/bicicleta|\bbike\b|ciclismo|ergometrica|pedal/.test(n)) return 'bicicleta';
  if (/eliptic|transport/.test(n)) return 'eliptico';
  if (/escada|stair|simulador de/.test(n)) return 'escada';
  if (/\bremo\b|remada/.test(n)) return 'remo';
  if (/pular corda|\bcorda\b/.test(n)) return 'corda';
  if (/caminhada|\bandar\b/.test(n)) return 'caminhada';
  if (/corrida|\bcorrer\b|trote/.test(n)) return 'corrida';
  if (/esteira/.test(n)) return 'esteira';
  return 'outro';
}

/**
 * MET sem usar a distância (2024 Adult Compendium of Physical Activities, pacompendium.com, conferido
 * em 23/12/2026; o código da tabela ao lado). Na bicicleta e nos aparelhos, os km do painel dependem
 * da marcha e da máquina: não dizem o esforço.
 */
const CARDIO_MET: Record<CardioKind, number> = {
  corrida: 7.5,        // 12020, trote no próprio ritmo
  caminhada: 3.8,      // 17190, ritmo moderado
  esteira: MET_CARDIO_DEFAULT, // sem distância não dá para saber se andou ou correu
  bicicleta: 6.8,      // 01200, ergométrica, geral
  spinning: 9.0,       // 01270
  eliptico: 6.0,       // 02048, moderado
  escada: 9.3,         // 02065
  remo: 5.0,           // 02071, moderado (até 100 W)
  corda: 11.0,         // 02068
  outro: MET_CARDIO_DEFAULT
};

/** Caminhada e corrida no plano: até que velocidade (km/h) vale cada MET (17151 a 17231 e 12045 a 12130). */
const SPEED_MET: readonly (readonly [number, number])[] = [
  [3.2, 2.3], [4.0, 2.8], [4.5, 3.0], [5.6, 3.8], [6.4, 4.8], [7.2, 5.5], [8.0, 7.0], [8.8, 8.5],
  [9.6, 9.0], [10.7, 9.3], [11.2, 10.5], [12.0, 11.0], [12.8, 11.8], [13.8, 12.0], [14.4, 12.5], [14.9, 13.0], [17.7, 14.8]
];

/** MET do cardio pela modalidade; na esteira, na caminhada e na corrida, pela velocidade média. */
export function cardioMet(kind: CardioKind, minutes: number, km: number): number {
  if (!(minutes > 0) || !(km > 0) || !(kind === 'corrida' || kind === 'caminhada' || kind === 'esteira')) return CARDIO_MET[kind];
  const kmh = km / (minutes / 60);
  return SPEED_MET.find(([top]) => kmh < top)?.[1] ?? 16.8;
}

/**
 * MET da musculação a partir do que foi feito: carga relativa ao peso corporal e densidade
 * (séries por minuto). Mantido entre 4,2 e 6,0 — 3x12 leve e 5x3 pesado não gastam igual,
 * mas nenhuma sessão de força vira corrida.
 */
export function strengthMet(sets: readonly LoggedSet[], bodyWeightKg: number, minutes: number,
  fallback = MET_STRENGTH_DEFAULT): number {
  if (!sets.length) return fallback;
  let reps = 0;
  let volume = 0;
  for (const s of sets) {
    reps += s.reps || 0;
    volume += (s.reps || 0) * (s.weight || 0);
  }
  const relativeLoad = reps && bodyWeightKg ? volume / reps / bodyWeightKg : 0.25;
  const density = minutes ? sets.length / minutes : 0.12;
  return Math.max(4.2, Math.min(6.0, 4.1 + Math.min(1.4, Math.max(0, relativeLoad) * 1.25) + Math.min(0.5, density * 2)));
}

export function kcal(met: number, bodyWeightKg: number, minutes: number): number {
  return met * bodyWeightKg * (minutes / 60);
}
