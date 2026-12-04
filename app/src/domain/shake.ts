// Y15: reconhece uma sacudida do celular pelo acelerômetro (devicemotion). Uma sacudida são
// algumas mudanças fortes de aceleração em menos de um segundo; depois, um tempo de descanso
// para o mesmo gesto não disparar duas vezes.

export interface ShakeOptions {
  /** Mudança mínima de aceleração entre duas leituras (m/s²) para contar como um tranco. */
  threshold?: number;
  /** Quantos trancos fazem uma sacudida. */
  hits?: number;
  /** Janela em que os trancos precisam acontecer (ms). */
  windowMs?: number;
  /** Depois de uma sacudida, quanto tempo ignora (ms). */
  cooldownMs?: number;
}

export function createShakeDetector({ threshold = 14, hits = 3, windowMs = 900, cooldownMs = 5000 }: ShakeOptions = {}) {
  let last: [number, number, number] | null = null;
  let jolts: number[] = [];
  let quietUntil = 0;
  /** Uma leitura do acelerômetro (com a gravidade); true quando completa uma sacudida. */
  return function feed(x: number, y: number, z: number, t: number): boolean {
    const prev = last;
    last = [x, y, z];
    if (!prev || t < quietUntil) return false;
    const delta = Math.hypot(x - prev[0], y - prev[1], z - prev[2]);
    if (delta < threshold) return false;
    jolts = [...jolts.filter(j => t - j <= windowMs), t];
    if (jolts.length < hits) return false;
    jolts = [];
    quietUntil = t + cooldownMs;
    return true;
  };
}

/** iPhone pede licença para ler o acelerômetro (só depois de um toque); os outros, não. */
export function motionNeedsPermission(): boolean {
  return typeof DeviceMotionEvent !== 'undefined' && typeof (DeviceMotionEvent as unknown as { requestPermission?: unknown }).requestPermission === 'function';
}

export async function askMotionPermission(): Promise<boolean> {
  if (!motionNeedsPermission()) return true;
  try {
    return (await (DeviceMotionEvent as unknown as { requestPermission(): Promise<string> }).requestPermission()) === 'granted';
  } catch {
    return false;
  }
}
