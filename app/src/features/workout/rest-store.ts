import { create } from 'zustand';

interface RestState {
  /** Fim do descanso em ms (Date.now), ou null se parado. */
  endsAt: number | null;
  total: number;
  /** T4: o exercício (índice no treino) cuja série começou o descanso. */
  source: number | null;
  /** T4: o último descanso que chegou ao fim (o tempo acabou ou "Pular"); `seq` muda a cada um. */
  ended: { source: number | null; seq: number } | null;
  /** W3: descanso parado com o treino pausado: os ms que faltavam. */
  pausedLeft: number | null;
  /** Y38: quando o tempo do descanso acabou (ms), para contar o que passou além dele; null sem contar. */
  overSince: number | null;
  pause(now?: number): void;
  resume(now?: number): void;
  start(seconds: number, now?: number, source?: number | null): void;
  add(seconds: number, now?: number): void;
  /** Para sem avisar ninguém (treino cancelado ou concluído). */
  stop(): void;
  /** Fim do descanso: o tempo acabou (`timeUp`, começa a contar o que passou) ou a pessoa pulou. */
  finish(timeUp?: boolean, now?: number): void;
  /** Y38: para de contar o tempo além do descanso. */
  dismissOver(): void;
}

export const useRestStore = create<RestState>((set, get) => ({
  endsAt: null,
  total: 0,
  source: null,
  ended: null,
  pausedLeft: null,
  overSince: null,
  start: (seconds, now = Date.now(), source = null) => { primeRestSound(); set({ endsAt: now + seconds * 1000, total: seconds, source, pausedLeft: null, overSince: null }); },
  // sem fim marcado, o alarme do Android é cancelado; ao continuar, é marcado de novo
  pause: (now = Date.now()) => {
    const { endsAt } = get();
    if (endsAt === null) return;
    set({ endsAt: null, pausedLeft: Math.max(1000, endsAt - now) });
  },
  resume: (now = Date.now()) => {
    const { pausedLeft } = get();
    if (pausedLeft === null) return;
    set({ endsAt: now + pausedLeft, pausedLeft: null });
  },
  add: (seconds, now = Date.now()) => {
    const { endsAt, total } = get();
    if (endsAt === null) return;
    const next = Math.max(now, endsAt + seconds * 1000);
    set({ endsAt: next, total: Math.max(1, total + seconds) });
  },
  stop: () => set({ endsAt: null, total: 0, source: null, pausedLeft: null, overSince: null }),
  finish: (timeUp = false, now = Date.now()) => {
    const { endsAt, source, ended } = get();
    if (endsAt === null) return;
    set({ endsAt: null, total: 0, source: null, ended: { source, seq: (ended?.seq ?? 0) + 1 }, overSince: timeUp ? Math.min(now, endsAt) : null });
  },
  dismissOver: () => set({ overSince: null })
}));

// Som do descanso (O13): um AudioContext só, destravado pelo toque que inicia o descanso (o
// navegador só deixa tocar som a partir de um gesto) e suspenso depois do aviso, para continuar
// funcionando após tela bloqueada ou troca de app.
let audio: AudioContext | null = null;

function audioContext(): AudioContext | null {
  try {
    if (!audio && typeof window.AudioContext === 'function') audio = new window.AudioContext();
  } catch { audio = null; }
  return audio;
}

/** Chamar no toque que inicia o descanso. */
export function primeRestSound(): void {
  const ctx = audioContext();
  if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
}

/** Aviso de fim do descanso: vibração e um bipe curto, conforme os ajustes. */
export function restAlert({ sound, vibrate }: { sound: boolean; vibrate: boolean }): void {
  if (vibrate && typeof navigator.vibrate === 'function') navigator.vibrate([0, 400, 200, 400]);
  if (!sound) return;
  const ctx = audioContext();
  if (!ctx) return;
  const beep = () => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
    osc.onended = () => { void ctx.suspend().catch(() => undefined); };
  };
  try {
    if (ctx.state === 'running') beep();
    else void ctx.resume().then(beep, () => undefined);
  } catch { /* sem áudio: fica a vibração */ }
}

/**
 * Fanfarra curta do level up do modo RPG (som próprio, feito em código): quatro notas subindo;
 * na troca de classe, uma oitava abaixo e mais lenta. Usa o mesmo AudioContext do descanso.
 */
export function playLevelUpSound(kind: 'level' | 'class'): void {
  const ctx = audioContext();
  if (!ctx) return;
  const notes = kind === 'class' ? [262, 330, 392, 523] : [523, 659, 784, 1047];
  const step = kind === 'class' ? 0.16 : 0.11;
  const play = () => {
    const t0 = ctx.currentTime + 0.02;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = t0 + i * step;
      const length = i === notes.length - 1 ? 0.7 : step * 1.6;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + length);
    });
  };
  try {
    if (ctx.state === 'running') play();
    else void ctx.resume().then(play, () => undefined);
  } catch { /* sem áudio: fica a animação */ }
}
