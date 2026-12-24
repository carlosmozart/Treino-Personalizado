// Diário do app para o relatório de conferência: o que aconteceu, sem cargas nem dados pessoais. Fica
// no aparelho, fora dos dados e dos backups, e guarda só os últimos registros.
import type { AppStore } from '../store/app-store';
import { usesRoom } from './native-core';

export interface AppEvent { at: string; text: string }

const KEY = 'vigor-diario';
/** Vários dias de treino: a pessoa só precisa gerar o relatório uma vez, no fim dos testes. */
const MAX = 600;

export function readEvents(): AppEvent[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((e): e is AppEvent => typeof e?.at === 'string' && typeof e?.text === 'string').slice(-MAX) : [];
  } catch { return []; }
}

export function logEvent(text: string, now = new Date()): void {
  try { localStorage.setItem(KEY, JSON.stringify([...readEvents(), { at: now.toISOString(), text }].slice(-MAX))); }
  catch { /* sem armazenamento: o diário não pode atrapalhar o app */ }
}

const MARKS = 'vigor-roteiro';

/** O que já aconteceu do roteiro de aparelho (test-checklist.ts). Não se perde quando o diário dá a volta. */
export function readMarks(): Record<string, number> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(MARKS) ?? '{}');
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number')) : {};
  } catch { return {}; }
}

export function mark(key: string, now = Date.now()): void {
  try { localStorage.setItem(MARKS, JSON.stringify({ ...readMarks(), [key]: now })); } catch { /* idem */ }
}

function finished(): string {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  mark('workout.done');
  if (offline) mark('workout.offline');
  if (usesRoom()) mark('base.room.workout');
  return `treino concluído e gravado${offline ? ', sem internet' : ''}`;
}

/** Acompanha o que muda no estado do app. */
export function startEventLog(store: Pick<AppStore, 'subscribe'>, log: (text: string) => void = logEvent): () => void {
  return store.subscribe((s, p) => {
    if (s.status !== p.status) log(s.status === 'ready' ? `dados abertos: ${s.data?.workouts.length ?? 0} treinos${s.session ? ', com treino em andamento' : ''}, ${Math.round(performance.now())} ms depois de abrir` : `dados: ${s.status}`);
    else if (!p.session && s.session) log('treino aberto');
    else if (p.session && !s.session) log(s.data?.workouts.some(w => w.id === p.session!.id) ? finished() : 'treino descartado');
    if (s.finishError && s.finishError !== p.finishError) log(`falha ao concluir o treino: ${s.finishError}`);
    if (s.saveError && !p.saveError) log(`falha ao gravar: ${s.saveError}`);
    if (!s.saveError && p.saveError) log('gravação voltou ao normal');
    const before = p.data?.workouts.length, after = s.data?.workouts.length;
    if (before !== undefined && after !== undefined && after !== before && !(p.session && !s.session)) log(`treinos no histórico: ${before} → ${after}`);
  });
}
