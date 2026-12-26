// KT13: em qual base o app lê e grava, e a troca do IndexedDB para o Room. A troca acontece ao abrir o app, antes
// de qualquer tela, lembrete ou gravação existir: ninguém escreve na origem enquanto ela é copiada. O Android
// guarda em que ponto está (AppBase.kt); aqui, depois de cada passo, pergunta de novo em vez de supor.
import { askBase, BaseError, clearSwitch, readSwitch, startAttempt, type AskDeps } from '../platform/native-core';
import type { AppData } from '../domain/model';
import { nativePhotos } from './native-photos';
import type { PhotoStorage } from './photos';
import { joinRecords, type DataRecord } from './records';
import { tableTotals, type TableTotals } from './rehearsal-check';
import { rehearse, type CopyBridge, type CopySource, type Rehearsal } from './rehearsal';
import type { Repository } from './repository';
import { roomRepository, type NativeData, type RecordPage, type RoomRepository } from './room-repository';
import type { StartupResult } from './startup';

/** 'room-failed': o banco novo não abre. 'room-unreadable': abre, mas o que está nele não. 'unknown': o Android não disse. */
export type BaseKind = 'indexeddb' | 'room' | 'room-failed' | 'room-unreadable' | 'unknown';

/** Depois de tantas vezes interrompida no meio, a troca é deixada de lado e o app abre como antes. */
const MAX_ATTEMPTS = 3;
const SWITCH_LIMIT_MS = 5 * 60_000;

export interface ActiveBaseDeps extends AskDeps {
  bridge: CopyBridge | null;
  idb: Repository;
  /** A origem, no IndexedDB. */
  source: CopySource;
  openIndexedDb(): Promise<StartupResult>;
  usePhotoStorage(photos: PhotoStorage): void;
  /** A troca começou ou terminou; na volta, o resultado. */
  onSwitch(state: 'running' | Rehearsal): void;
  now?: () => Date;
}

export const nativeData = (bridge: CopyBridge): NativeData => {
  const call = <T>(method: string, input: object = {}) => bridge.call(method, input) as Promise<T>;
  return {
    send: r => call('send', r), find: attemptId => call('find', { attemptId }), stage: async o => { await call('stage', o); },
    page: o => call('page', o), draft: () => call('draft'), previous: o => call('previous', o), workouts: o => call('workouts', o), exercise: o => call('exercise', o)
  };
};

export function activeBase(deps: ActiveBaseDeps) {
  const { bridge, idb, storage } = deps, now = deps.now ?? (() => new Date());
  let kind: BaseKind = 'indexeddb', current: Repository = idb, room: RoomRepository | null = null;

  const ask = async () => {
    try { return await askBase(deps); }
    catch (e) { kind = e instanceof BaseError && e.state === 'failed' ? 'room-failed' : 'unknown'; throw e; }
  };
  /** Copia, confere e, com tudo igual, faz a cópia valer. */
  const copyInto = (to: CopyBridge, source: CopySource) => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), SWITCH_LIMIT_MS);
    return rehearse(to, source, now(), {
      signal: stop.signal,
      keep: async generation => { await to.call('promote', { generation, at: now().toISOString() }); }
    }).finally(() => clearTimeout(timer));
  };

  /** A troca pedida pela pessoa. Devolve onde os dados ficaram. */
  async function switchBase(to: CopyBridge): Promise<'indexeddb' | 'room'> {
    const attempts = startAttempt(storage);
    let result: Rehearsal | null = null;
    if (attempts <= MAX_ATTEMPTS) { deps.onSwitch('running'); result = await copyInto(to, deps.source); }
    // a resposta da última chamada pode ter se perdido: vale o que o Android diz agora. Sem saber, ninguém abre nada
    const after = await ask();
    if (after === 'indexeddb') await to.call('end', {}).catch(() => undefined);
    clearSwitch(storage);
    deps.onSwitch({
      ...(result ?? { resumed: true, restarts: 0, ms: 0, parts: {}, photos: 0, peakBytes: 0, reopened: false, differences: [], notes: [], reason: `foi interrompida ${MAX_ATTEMPTS} vezes` }),
      outcome: after === 'room' ? 'same' : result?.outcome === 'different' ? 'different' : 'failed'
    });
    return after;
  }

  async function openRoom(to: CopyBridge): Promise<StartupResult> {
    // até os dados abrirem, qualquer erro é do conteúdo: o IndexedDB não entra mais
    kind = 'room-unreadable';
    room ??= roomRepository(nativeData(to), idb);
    current = room;
    deps.usePhotoStorage(nativePhotos(to));
    const data = await room.load();
    if (!data) throw new Error('O banco de dados do Android abriu sem os dados.');
    kind = 'room';
    return { kind: 'existing', data };
  }

  async function readRoom(to: CopyBridge): Promise<{ data: unknown; session?: unknown } | null> {
    const records: DataRecord[] = [];
    let cursor: string | null = null;
    do {
      const page = await to.call('page', { cursor, limit: 100 }) as RecordPage;
      records.push(...page.records);
      cursor = page.next;
    } while (cursor);
    const data = joinRecords(records);
    return data && { data, session: (await to.call('draft', {}) as { session: unknown }).session ?? undefined };
  }

  return {
    get kind() { return kind; },

    async load(): Promise<StartupResult> {
      let base = await ask();
      if (base === 'indexeddb' && bridge && readSwitch(storage) !== null) base = await switchBase(bridge);
      if (base === 'room') {
        if (!bridge) { kind = 'unknown'; throw new BaseError('unknown', 'este APK não sabe ler o banco novo'); }
        clearSwitch(storage);
        return openRoom(bridge);
      }
      kind = 'indexeddb';
      return deps.openIndexedDb();
    },

    /** O que sair do banco novo quando ele não abre direito; null se nem isso dá para ler. */
    rescue: async () => (bridge ? readRoom(bridge).catch(() => null) : null),

    /** A pessoa escolheu um backup para o lugar de dados que não abrem. O que havia fica guardado. */
    async recover(data: AppData): Promise<void> {
      if (!bridge) throw new Error('Sem o banco de dados do Android.');
      if (kind === 'room-unreadable') { await room!.overwrite(data, now().toISOString()); return; }
      if (kind !== 'room-failed') throw new Error('O Android não disse onde estão os dados.');
      await bridge.call('setAside', {});
      const result = await copyInto(bridge, { ...deps.source, read: async () => ({ data, session: null, previous: null }) });
      if (result.outcome !== 'same') throw new Error(`O backup não entrou no banco novo: ${result.reason ?? result.differences.join(', ')}`);
    },

    /** Confere o banco novo com o que está na tela; null se ele não é a base. */
    async verify(data: AppData): Promise<string[] | null> {
      if (kind !== 'room' || !bridge) return null;
      const got = await bridge.call('check', {}) as TableTotals & { integrity: string; references: boolean }, want = tableTotals(data);
      return [
        ...(got.integrity === 'ok' ? [] : ['integridade do banco']), ...(got.references ? [] : ['ligações entre as tabelas']),
        ...(['workouts', 'exercises', 'sets', 'volumeG'] as const).filter(k => got[k] !== want[k]).map(k => ({ workouts: 'treinos', exercises: 'exercícios', sets: 'séries', volumeG: 'volume' })[k])
      ];
    },

    /** O Repository da base que vale agora. A chave do backup automático fica sempre no navegador. */
    repo: {
      saveData: d => current.saveData(d),
      loadSession: () => current.loadSession(),
      saveSession: (s, expectedId) => current.saveSession(s, expectedId),
      finishSession: (d, id) => current.finishSession(d, id),
      replaceData: (d, p) => current.replaceData(d, p),
      refresh: async () => (await current.refresh?.()) ?? null,
      loadPrevious: () => current.loadPrevious(),
      dropPrevious: () => current.dropPrevious(),
      loadAutoBackupKey: () => idb.loadAutoBackupKey(),
      saveAutoBackupKey: k => idb.saveAutoBackupKey(k)
    } satisfies Repository as Repository
  };
}
export type ActiveBase = ReturnType<typeof activeBase>;
