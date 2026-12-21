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
import type { Repository } from '../storage/repository';
import type { StartupResult } from '../storage/startup';

export interface AppStoreDeps {
  load: () => Promise<StartupResult>;
  repo: Repository;
  now?: () => Date;
  makeId?: () => string;
  saveDelay?: number;
  /** Chamado a cada mudança local nos dados (a sincronização marca como pendente). */
  onDataChanged?: (data: AppData) => void;
}

export interface AppState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  /** Última falha ao gravar; a interface avisa e sugere exportar o backup. */
  saveError: string | null;
  data: AppData | null;
  session: ActiveSession | null;
  startup: { kind: StartupResult['kind']; report?: MigrationReport } | null;
  /** Recompensas ainda não mostradas, em ordem. */
  events: RewardEvent[];

  /** Abre os dados. Depois de uma falha, chamar de novo tenta outra vez. */
  init(): Promise<void>;
  /** Aplica uma ação pura do domínio aos dados. */
  run(action: (data: AppData, now: Date) => actions.ActionResult): void;
  startWorkout(planId: string, dayKey: DayKey): boolean;
  /** Repetir hoje (R4) um treino do histórico. Não substitui um treino em andamento. */
  repeatWorkout(workoutId: string): boolean;
  /** M15: abre uma sessão montada fora (treino passado). Não substitui um treino em andamento. */
  openSession(session: ActiveSession): boolean;
  updateSession(change: (session: ActiveSession) => ActiveSession): void;
  discardWorkout(): void;
  /** `at`: a hora do fim (W4: o treino esquecido acaba na última série mais o descanso). */
  finishWorkout(at?: Date, auto?: boolean): 'saved' | 'empty' | 'no-session';
  takeEvents(): RewardEvent[];
  /** Grava o que estiver pendente (ao sair do app, antes de exportar). */
  flush(): Promise<void>;
  /** Dados vindos da nuvem, já juntados com os locais: aplica e grava, sem nova sincronização. */
  applySynced(data: AppData): void;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createAppStore(deps: AppStoreDeps) {
  const now = deps.now ?? (() => new Date());
  const makeId = deps.makeId ?? (() => crypto.randomUUID());
  let dataPersister: Persister<AppData>;
  let sessionPersister: Persister<ActiveSession | null>;
  let initializing: Promise<void> | null = null;

  const store = create<AppState>()((set, get) => {
    const onError = (error: unknown) => set({ saveError: message(error) });
    // o aviso só some quando nem os dados nem o treino em andamento têm falha pendente
    const onSaved = () => { if (get().saveError && !dataPersister.failure && !sessionPersister.failure) set({ saveError: null }); };
    const options = { delay: deps.saveDelay ?? 250, onError, onSaved };
    /** Há um treino concluído que ainda pode não estar no histórico gravado. */
    let finishedUnsaved = false;
    dataPersister = createPersister(value => deps.repo.saveData(value), options);
    sessionPersister = createPersister(async value => {
      // a sessão gravada é a única cópia do treino concluído até o histórico ser salvo: só depois
      // disso ela pode ser apagada (ou dar lugar a outro treino)
      if (finishedUnsaved) {
        await dataPersister.flush();
        if (dataPersister.failure) throw dataPersister.failure.error;
        finishedUnsaved = false;
      }
      await deps.repo.saveSession(value);
    }, options);

    function commit(data: AppData, events: RewardEvent[]) {
      set(state => ({ data, events: events.length ? [...state.events, ...events] : state.events }));
      dataPersister.schedule(data);
      deps.onDataChanged?.(data);
    }

    return {
      status: 'loading',
      error: null,
      saveError: null,
      data: null,
      session: null,
      startup: null,
      events: [],

      init() {
        initializing ??= (async () => {
          if (get().status === 'error') set({ status: 'loading', error: null });
          try {
            const result = await deps.load();
            const session = await deps.repo.loadSession();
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

      startWorkout(planId, dayKey) {
        const { data } = get();
        if (!data) return false;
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
        set({ session: null });
        sessionPersister.schedule(null);
      },

      finishWorkout(at, auto) {
        const { data, session: open } = get();
        if (!data || !open) return 'no-session';
        const t = at ?? now();
        // W4: o salvo sozinho leva a marca (e pode ser reaberto); concluir de novo tira a marca
        const { autoFinished: _a, ...rest } = open;
        const session = auto ? { ...rest, autoFinished: true as const } : rest;
        const result = actions.finishWorkout(data, session, t);
        if (result.kind === 'empty') return 'empty';
        const unlocked = unlockAchievements(result.data, t);
        commit(unlocked.data, [...result.events, ...unlocked.events]);
        finishedUnsaved = true;
        set({ session: null });
        sessionPersister.schedule(null);
        return 'saved';
      },

      takeEvents() {
        const { events } = get();
        if (events.length) set({ events: [] });
        return events;
      },

      applySynced(data) {
        set({ data });
        dataPersister.schedule(data);
      },

      async flush() {
        await Promise.all([dataPersister.flush(), sessionPersister.flush()]);
      }
    };
  });
  return store;
}

export type AppStore = ReturnType<typeof createAppStore>;
