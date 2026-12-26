// Estado central do app: os dados do usuário, o treino em andamento e os eventos de recompensa
// ainda não exibidos. As regras ficam em domain/; aqui só se aplica a ação e se agenda a gravação.
import { create } from 'zustand';
import * as actions from '../domain/actions';
import { unlockAchievements } from '../domain/achievements';
import type { DayKey } from '../domain/ai-plan';
import type { AppData } from '../domain/model';
import type { MigrationReport } from '../domain/legacy/migrate';
import type { RewardEvent } from '../domain/rewards';
import { repeatSession, startSession, type ActiveSession } from '../domain/session';
import { createPersister, type Persister } from '../storage/persister';
import { RevisionConflictError, UnconfirmedOperationError } from '../storage/room-repository';
import { SessionConflictError } from '../storage/app-db';
import { mergeData } from '../storage/records';
import type { Repository } from '../storage/repository';
import type { StartupResult } from '../storage/startup';

export interface AppStoreDeps {
  load: () => Promise<StartupResult>;
  repo: Repository;
  now?: () => Date;
  makeId?: () => string;
  saveDelay?: number;
}

/**
 * O resultado de concluir: 'saved' só depois de o banco confirmar. 'busy': já está sendo salvo.
 * 'conflict' (outra janela gravou outro treino) e 'failed': o treino continua aberto; dá para tentar de novo.
 */
export type FinishOutcome = 'saved' | 'empty' | 'no-session' | 'busy' | 'conflict' | 'failed';

export interface AppState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  /** Última falha ao gravar; a interface avisa e sugere exportar o backup. */
  saveError: string | null;
  saveConflict: boolean;
  data: AppData | null;
  session: ActiveSession | null;
  /** O id do treino que está sendo salvo no histórico agora. */
  finishing: string | null;
  /** Por que a última tentativa de concluir falhou; some ao tentar de novo. */
  finishError: string | null;
  finishUncertain: boolean;
  startup: { kind: StartupResult['kind']; report?: MigrationReport } | null;
  /** Recompensas ainda não mostradas, em ordem. */
  events: RewardEvent[];

  /** Abre os dados. Depois de uma falha, chamar de novo tenta outra vez. */
  init(): Promise<void>;
  /** Aplica uma ação pura do domínio aos dados. */
  run(action: (data: AppData, now: Date) => actions.ActionResult): void;
  /**
   * KT03: restaura um backup: grava os dados novos e os de antes numa transação só, e só então os
   * mostra. O treino aberto continua. Devolve null, ou por que não deu (nada muda).
   */
  restore(action: (data: AppData, now: Date) => actions.ActionResult): Promise<string | null>;
  /** Volta aos dados de antes da última restauração (os de agora ficam guardados no lugar deles). */
  undoRestore(): Promise<string | null>;
  startWorkout(planId: string, dayKey: DayKey): boolean;
  /** Repetir hoje (R4) um treino do histórico. Não substitui um treino em andamento. */
  repeatWorkout(workoutId: string): boolean;
  /** M15: abre uma sessão montada fora (treino passado). Não substitui um treino em andamento. */
  openSession(session: ActiveSession): boolean;
  updateSession(change: (session: ActiveSession) => ActiveSession): void;
  discardWorkout(): void;
  /** `at`: a hora do fim (W4: o treino esquecido acaba na última série mais o descanso). */
  finishWorkout(at?: Date, auto?: boolean): Promise<FinishOutcome>;
  takeEvents(): RewardEvent[];
  /** KT16: traz para a tela o que uma tela em Kotlin gravou, sem perder o que mudou aqui. */
  adopt(): Promise<void>;
  /** Grava o que estiver pendente (ao sair do app, antes de exportar). */
  flush(): Promise<void>;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createAppStore(deps: AppStoreDeps) {
  const now = deps.now ?? (() => new Date());
  const makeId = deps.makeId ?? (() => crypto.randomUUID());
  let dataPersister: Persister<AppData>;
  let sessionPersister: Persister<ActiveSession | null>;
  let initializing: Promise<void> | null = null;

  const store = create<AppState>()((set, get) => {
    const onError = (error: unknown) => set({ saveError: message(error), saveConflict: error instanceof RevisionConflictError || error instanceof SessionConflictError });
    // o aviso só some quando nem os dados nem o treino em andamento têm falha pendente
    const onSaved = () => { if (get().saveError && !dataPersister.failure && !sessionPersister.failure) set({ saveError: null, saveConflict: false }); };
    const options = { delay: deps.saveDelay ?? 250, onError, onSaved };
    dataPersister = createPersister(value => deps.repo.saveData(value), options);
    let draftId: string | null = null;
    sessionPersister = createPersister(async value => {
      await deps.repo.saveSession(value, draftId);
      draftId = value?.id ?? null;
    }, options);

    /** Os dados com o treino concluído, sem publicar nada. */
    function conclude(data: AppData, open: ActiveSession, t: Date, auto: boolean | undefined) {
      // W4: o salvo sozinho leva a marca (e pode ser reaberto); concluir de novo tira a marca
      const { autoFinished: _a, ...rest } = open;
      const result = actions.finishWorkout(data, auto ? { ...rest, autoFinished: true as const } : rest, t);
      if (result.kind === 'empty') return null;
      const unlocked = unlockAchievements(result.data, t);
      return { data: unlocked.data, events: [...result.events, ...unlocked.events] };
    }

    /** Grava o treino concluído e só então o publica. Roda com as duas filas de gravação paradas. */
    async function saveFinished(id: string, t: Date, auto: boolean | undefined): Promise<FinishOutcome> {
      const { data, session } = get();
      if (!data || session?.id !== id) return 'no-session';
      let snapshot = { data, session };
      let saved = conclude(data, session, t, auto);
      if (!saved) return 'empty';
      // A sessão pode mudar durante a transação. Só publicar a versão que o banco confirmou.
      for (;;) {
        await deps.repo.finishSession(saved.data, id);
        draftId = null;
        const latest = get();
        if (latest.session === snapshot.session && latest.data === snapshot.data) break;
        snapshot = { data: latest.data!, session: latest.session! };
        saved = conclude(snapshot.data, snapshot.session, t, auto) ?? conclude(snapshot.data, session, t, auto)!;
      }
      // Descarta apenas os valores antigos das filas paradas. A transação já gravou o resultado.
      dataPersister.clearPending();
      sessionPersister.clearPending();
      const final = saved;
      set(state => ({ data: final.data, session: null, events: [...state.events, ...final.events] }));
      return 'saved';
    }

    function commit(data: AppData, events: RewardEvent[]) {
      set(state => ({ data, events: events.length ? [...state.events, ...events] : state.events }));
      dataPersister.schedule(data);
    }

    /** Troca todos os dados com a fila de gravação parada; em falha, tudo fica como estava. */
    async function replaceAll(t: Date, apply: (from: AppData) => actions.ActionResult): Promise<string | null> {
      try {
        await dataPersister.exclusive(async () => {
          const before = get().data;
          if (!before) throw new Error('Os dados ainda não abriram.');
          const next = apply(before);
          await deps.repo.replaceData(next.data, { at: t.toISOString(), data: before });
          // algo mudou durante a gravação: aplica de novo por cima; o que ficou na fila é de antes
          const latest = get().data!;
          const final = latest === before ? next : apply(latest);
          if (latest !== before || dataPersister.pending) dataPersister.schedule(final.data);
          set(state => ({ data: final.data, events: [...state.events, ...final.events] }));
        });
        return null;
      } catch (error) { return message(error); }
    }

    return {
      status: 'loading',
      error: null,
      saveError: null,
      saveConflict: false,
      data: null,
      session: null,
      finishing: null,
      finishError: null,
      finishUncertain: false,
      startup: null,
      events: [],

      init() {
        initializing ??= (async () => {
          if (get().status === 'error') set({ status: 'loading', error: null });
          try {
            const result = await deps.load();
            const session = await deps.repo.loadSession();
            draftId = session?.id ?? null;
            set({
              status: 'ready',
              data: result.data,
              session,
              startup: result.kind === 'migrated' ? { kind: result.kind, report: result.report } : { kind: result.kind }
            });
            get().run(actions.dailyCheck);
          } catch (error) {
            set({ status: 'error', error: message(error) });
          }
        })();
        // a tela de erro pode tentar de novo
        void initializing.then(() => { if (get().status === 'error') initializing = null; });
        return initializing;
      },

      run(action) {
        const { data } = get();
        if (!data) return;
        const t = now();
        const result = action(data, t);
        if (result.data !== data) {
          const unlocked = unlockAchievements(result.data, t);
          commit(unlocked.data, [...result.events, ...unlocked.events]);
        }
        else if (result.events.length) set(state => ({ events: [...state.events, ...result.events] }));
      },

      async restore(action) {
        if (get().finishing) return 'O treino está sendo salvo. Tente de novo em instantes.';
        const t = now();
        const apply = (from: AppData) => {
          const result = action(from, t);
          const unlocked = unlockAchievements(result.data, t);
          return { data: unlocked.data, events: [...result.events, ...unlocked.events] };
        };
        return replaceAll(t, apply);
      },

      async undoRestore() {
        try {
          const previous = await deps.repo.loadPrevious();
          if (!previous) return 'Não há dados guardados de antes.';
          return await replaceAll(now(), () => ({ data: previous.data, events: [] }));
        } catch (error) { return message(error); }
      },

      startWorkout(planId, dayKey) {
        const { data } = get();
        if (!data || get().finishing) return false;
        const started = startSession(data, planId, dayKey, now(), makeId());
        if (!started) return false;
        // W11: com a prévia ligada, o treino abre nela e o relógio começa no "Começar"
        const session = data.settings.previewBeforeStart ? { ...started, preview: true as const } : started;
        set({ session });
        sessionPersister.schedule(session);
        return true;
      },

      repeatWorkout(workoutId) {
        const { data, session: running } = get();
        const workout = data?.workouts.find(w => w.id === workoutId);
        if (!data || !workout || running) return false;
        const session = repeatSession(data, workout, now(), makeId());
        if (!session) return false;
        set({ session });
        sessionPersister.schedule(session);
        return true;
      },

      openSession(session) {
        if (get().session) return false;
        set({ session });
        sessionPersister.schedule(session);
        return true;
      },

      updateSession(change) {
        const { session } = get();
        if (!session) return;
        const changed = change(session);
        if (changed === session) return;
        // W4: qualquer mexida no treino conta como atividade
        const next = { ...changed, lastActivityAt: now().toISOString() };
        set({ session: next });
        sessionPersister.schedule(next);
      },

      discardWorkout() {
        if (get().finishing) return;
        set({ session: null, finishError: null });
        sessionPersister.schedule(null);
      },

      async finishWorkout(at, auto) {
        const { data, session: open, finishing } = get();
        if (finishing) return 'busy';
        if (!data || !open) return 'no-session';
        const t = at ?? now();
        if (!conclude(data, open, t, auto)) return 'empty';
        set({ finishing: open.id, finishError: null, finishUncertain: false });
        try {
          // o último rascunho primeiro: se a conclusão falhar, é ele que sobra
          await get().flush();
          const unsaved = sessionPersister.failure ?? dataPersister.failure;
          if (unsaved) throw unsaved.error;
          return await dataPersister.exclusive(() => sessionPersister.exclusive(() => saveFinished(open.id, t, auto)));
        } catch (error) {
          set({ finishError: message(error), finishUncertain: error instanceof RevisionConflictError || error instanceof UnconfirmedOperationError });
          return error instanceof SessionConflictError ? 'conflict' : 'failed';
        } finally {
          set({ finishing: null });
        }
      },

      takeEvents() {
        const { events } = get();
        if (events.length) set({ events: [] });
        return events;
      },

      adopt() {
        return dataPersister.exclusive(async () => {
          const news = await deps.repo.refresh?.();
          const mine = get().data;
          if (!news || !mine) return;
          const data = mergeData(news.from, mine, news.to);
          set({ data });
          if (data !== news.to || dataPersister.pending) dataPersister.schedule(data);
        });
      },

      async flush() {
        await Promise.all([dataPersister.flush(), sessionPersister.flush()]);
      }
    };
  });
  return store;
}

export type AppStore = ReturnType<typeof createAppStore>;
