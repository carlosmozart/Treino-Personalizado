// Instância usada pelo app. Os testes criam a sua com createAppStore e dependências falsas.
import { create } from 'zustand';
import { useErrorLog } from '../platform/error-log';
import { logEvent, mark } from '../platform/event-log';
import { idbSource } from '../platform/data-copy';
import { baseBridge, describeCore } from '../platform/native-core';
import { activeBase } from '../storage/active-base';
import { usePhotoStorage } from '../storage/photos';
import { rehearsalLines } from '../storage/rehearsal';
import { idbRepository } from '../storage/repository';
import { loadOrMigrate } from '../storage/startup';
import { createAppStore } from './app-store';

/** A última troca de base neste aparelho, para a tela e o relatório. */
export interface SwitchNote { at: string; outcome: 'same' | 'different' | 'failed'; reason?: string; lines: string[] }
const NOTE_KEY = 'treino-troca-resultado';
export function lastSwitch(): SwitchNote | null {
  try { return JSON.parse(localStorage.getItem(NOTE_KEY) ?? 'null') as SwitchNote | null; } catch { return null; }
}

/** KT13: os dados estão sendo levados para o banco novo; a tela só mostra isso. */
export const useSwitching = create<{ on: boolean }>(() => ({ on: false }));

// KT13: nada é lido nem gravado antes de o Android dizer qual base vale
export const base = activeBase({
  describe: describeCore(),
  storage: localStorage,
  onProblem: e => useErrorLog.getState().report(e, 'Núcleo do Android'),
  bridge: baseBridge(),
  idb: idbRepository(),
  source: idbSource,
  openIndexedDb: () => loadOrMigrate({ storage: localStorage, idb: indexedDB }),
  usePhotoStorage,
  onSwitch: state => {
    useSwitching.setState({ on: state === 'running' });
    if (state === 'running') return;
    const note: SwitchNote = { at: new Date().toISOString(), outcome: state.outcome, ...(state.reason ? { reason: state.reason } : {}), lines: rehearsalLines(state) };
    try { localStorage.setItem(NOTE_KEY, JSON.stringify(note)); } catch { /* sem armazenamento */ }
    logEvent(`troca para o banco novo: ${{ same: 'feita', different: 'cancelada, a cópia ficou diferente', failed: 'não feita' }[state.outcome]}`);
    if (state.outcome === 'same') mark('base.room');
  }
});
export const repo = base.repo;

export const useAppStore = createAppStore({ load: () => base.load(), repo });

/** Grava o pendente quando o app vai para segundo plano: no Android ele pode ser encerrado ali. */
export function flushOnHide(target: Pick<Document, 'addEventListener' | 'visibilityState'> = document, win: Pick<Window, 'addEventListener'> = window) {
  const flush = () => { void useAppStore.getState().flush(); };
  target.addEventListener('visibilitychange', () => { if (target.visibilityState === 'hidden') flush(); });
  win.addEventListener('pagehide', flush);
}
