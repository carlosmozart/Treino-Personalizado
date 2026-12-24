// KT10: a primeira pergunta ao lado nativo, antes de abrir os dados: que contrato ele fala, onde está
// a base que vale e o que este aparelho tem. Depois da passagem para o Room (KT13), nada volta a gravar
// no IndexedDB.
import { isAndroid } from './platform';

/** A versão do contrato que esta página fala (BridgeContract.VERSION, no Kotlin). */
export const CONTRACT = 1;
const BASES = ['indexeddb', 'room'] as const;
const MIGRATIONS = ['none', 'running', 'done', 'failed'] as const;

export interface CoreDescription {
  minContract: number;
  contract: number;
  base: (typeof BASES)[number];
  migration: (typeof MIGRATIONS)[number];
  revision: number;
  features: string[];
  /** Por que a base não abriu, sem dados da pessoa. */
  reason?: string;
}

interface NativeCorePlugin { describe(): Promise<unknown>; data?(o: { method: string; input: string }): Promise<{ value: string }>; engine?(o: { input: string }): Promise<{ value: string }> }

function plugin(): NativeCorePlugin | undefined {
  if (!isAndroid()) return undefined;
  return (globalThis as { Capacitor?: { Plugins?: { NativeCore?: NativeCorePlugin } } }).Capacitor?.Plugins?.NativeCore;
}

/** Confere a resposta; null se não tem a forma combinada. */
export function parseDescription(value: unknown): CoreDescription | null {
  if (!value || typeof value !== 'object') return null;
  const d = value as Record<string, unknown>;
  const whole = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
  if (!whole(d.minContract) || !whole(d.contract) || !whole(d.revision)) return null;
  if (!BASES.includes(d.base as never) || !MIGRATIONS.includes(d.migration as never)) return null;
  if (!Array.isArray(d.features) || d.features.some(f => typeof f !== 'string')) return null;
  if (d.reason !== undefined && typeof d.reason !== 'string') return null;
  return d as unknown as CoreDescription;
}

/** Os dados não estão onde esta página pode ler e gravar agora. */
export const NATIVE_BASE_ERROR = 'Os dados estão no banco do Android, que não abriu';
/** 'failed': o Android respondeu que não abriu. 'unknown': não respondeu, ou não dá para falar com ele. */
export class BaseError extends Error {
  constructor(readonly state: 'failed' | 'unknown', why: string) { super(`${NATIVE_BASE_ERROR}: ${why}`); this.name = 'BaseError'; }
}

/** Marca de que este aparelho já passou para o Room. */
const ROOM_KEY = 'treino-base-room';
export const usesRoom = () => { try { return localStorage.getItem(ROOM_KEY) !== null; } catch { return false; } };
/** A troca que a pessoa pediu: quantas vezes já começou. Fica até se saber como terminou. */
const SWITCH_KEY = 'treino-troca';
const TIMEOUT_MS = 3000;
/** Com o Room em jogo não há como seguir sem a resposta: vale esperar mais. */
const PATIENT_MS = 15_000;

type Marks = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const readSwitch = (storage: Marks): number | null => { const v = storage.getItem(SWITCH_KEY); return v === null ? null : Number(v) || 0; };
export const requestSwitch = (storage: Marks) => storage.setItem(SWITCH_KEY, '0');
export const clearSwitch = (storage: Marks) => storage.removeItem(SWITCH_KEY);
export function startAttempt(storage: Marks): number {
  const n = (readSwitch(storage) ?? 0) + 1;
  storage.setItem(SWITCH_KEY, String(n));
  return n;
}

export interface AskDeps {
  describe: (() => Promise<unknown>) | null;
  storage: Marks;
  /** A resposta não veio, mas dá para seguir. */
  onProblem(e: unknown): void;
  timeoutMs?: number;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('o Android não respondeu')), ms); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/**
 * Em qual base abrir, ou lança. Sem resposta, segue no IndexedDB só se este aparelho nunca passou para o Room nem
 * começou a passar: até lá, ele é a única base que existiu, e travar a abertura esconderia os dados à toa.
 */
export async function askBase({ describe, storage, onProblem, timeoutMs }: AskDeps): Promise<'indexeddb' | 'room'> {
  if (!describe) return 'indexeddb';
  const was = storage.getItem(ROOM_KEY) !== null, marked = was || !!readSwitch(storage);
  let found: CoreDescription | null;
  try {
    found = parseDescription(await withTimeout(describe(), timeoutMs ?? (marked ? PATIENT_MS : TIMEOUT_MS)));
    if (!found) throw new Error('resposta do Android fora do formato');
  } catch (e) {
    if (marked) throw new BaseError('unknown', e instanceof Error ? e.message : String(e));
    onProblem(e);
    return 'indexeddb';
  }
  if (found.base === 'room') storage.setItem(ROOM_KEY, '1');
  if (CONTRACT < found.minContract || CONTRACT > found.contract) throw new BaseError('unknown', `contrato ${CONTRACT}, o Android fala de ${found.minContract} a ${found.contract}`);
  if (found.base === 'room') {
    if (found.migration !== 'done') throw new BaseError('failed', found.reason ?? 'sem motivo informado');
    return 'room';
  }
  // o IndexedDB daqui é o de antes da troca: abrir por ele esconderia os treinos feitos depois
  if (was) throw new BaseError('failed', 'o banco novo sumiu do aparelho');
  return 'indexeddb';
}

/** A pergunta de verdade, para a abertura do app e o relatório. */
export function describeCore(): (() => Promise<unknown>) | null {
  const p = plugin();
  return p ? () => p.describe() : null;
}

/** Uma chamada sem resposta vira erro: quem grava pergunta depois se ela chegou. */
const CALL_LIMIT_MS = 30_000;

/** Os dados no Android (AppBase.kt). Null na web e num APK que ainda não tem isso. */
export function baseBridge(): { call(method: string, input: object): Promise<unknown> } | null {
  const p = plugin();
  if (!p?.data) return null;
  return { call: async (method, input) => JSON.parse((await withTimeout(p.data!({ method, input: JSON.stringify(input) }), CALL_LIMIT_MS)).value) as unknown };
}

/** KT15: o motor em Kotlin, só para comparar. Null na web e num APK sem ele. */
export function engineBridge(): ((ask: object) => Promise<unknown>) | null {
  const p = plugin();
  if (!p?.engine) return null;
  return async ask => JSON.parse((await withTimeout(p.engine!({ input: JSON.stringify(ask) }), CALL_LIMIT_MS)).value) as unknown;
}
