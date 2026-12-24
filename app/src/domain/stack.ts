// T23: pilha de pesos da máquina. A pessoa diz os pesos que o pino escolhe ("5, 10, 15" ou
// "5-100/5"), e a carga sugerida e os botões de carga andam de pino em pino.

import { equipmentTag } from '../data/exercise-library';

const roundKg = (n: number) => Math.round(n * 100) / 100;

/**
 * Lê a pilha: números separados por vírgula, espaço ou ponto e vírgula, e faixas "início-fim/passo"
 * (vírgula decimal vale: "2,5-40/2,5"). Até 60 pesos, em ordem, sem repetir.
 */
const MAX_WEIGHTS = 60;
/** O app guarda centésimos de quilo: passo menor que isso não existe. */
const MIN_STEP = 0.01;

export function parseStack(input: string): number[] {
  // uma pilha cabe em poucas letras; o resto é texto colado por engano
  const text = input.slice(0, 600);
  const out = new Set<number>();
  const num = (s: string) => Number(s.replace(',', '.'));
  // "5,10,15" (duas vírgulas ou mais, sem faixa) é lista; "2,5" é um número com vírgula decimal
  const parts = text.split(/[;\s]+|,(?!\d)|,\s/).map(p => p.trim()).filter(Boolean)
    .flatMap(p => ((p.match(/,/g) ?? []).length >= 2 && !p.includes('-') ? p.split(',') : [p]));
  for (const part of parts) {
    const range = /^(\d+(?:[.,]\d+)?)-(\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)$/.exec(part);
    if (range) {
      const [a, b, step] = [num(range[1]!), num(range[2]!), num(range[3]!)];
      if (!Number.isFinite(b) || !(step >= MIN_STEP)) continue;
      for (let i = 0, w = a; i <= MAX_WEIGHTS && w <= b + 1e-9 && w < 1000; i++, w = a + i * step) if (w > 0) out.add(roundKg(w));
      continue;
    }
    const n = num(part);
    if (Number.isFinite(n) && n > 0 && n < 1000) out.add(roundKg(n));
  }
  return [...out].sort((x, y) => x - y).slice(0, MAX_WEIGHTS);
}

/** "5, 10, 15 … 100" para mostrar. */
export function formatStack(stack: readonly number[]): string {
  const kg = (n: number) => String(n).replace('.', ',');
  if (stack.length <= 6) return stack.map(kg).join(', ');
  return `${stack.slice(0, 3).map(kg).join(', ')} … ${kg(stack[stack.length - 1]!)}`;
}

/**
 * Y48: os pesos em que a carga do exercício anda: a pilha da máquina do plano (T23) ou, num
 * exercício com halteres, os halteres que a pessoa tem (Perfil). Sem nenhum, null.
 */
export function ownedLoads(name: string, planStack: readonly number[] | undefined, dumbbells: readonly number[] | undefined): { stack: number[]; kind: 'pilha' | 'halteres' } | null {
  if (planStack?.length) return { stack: [...planStack], kind: 'pilha' };
  if (dumbbells?.length && equipmentTag(name) === 'Halteres') return { stack: [...dumbbells], kind: 'halteres' };
  return null;
}

/** O peso da pilha: o primeiro acima, o primeiro abaixo ou o mais perto. Sem degrau para aquele lado (ou sem pilha), o próprio peso. */
export function snapStack(weight: number, stack: readonly number[] | undefined, mode: 'up' | 'down' | 'near'): number {
  if (!stack?.length) return weight;
  if (mode === 'up') return stack.find(w => w > weight + 1e-9) ?? weight;
  if (mode === 'down') return [...stack].reverse().find(w => w < weight - 1e-9) ?? weight;
  return stack.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), stack[0]!);
}
