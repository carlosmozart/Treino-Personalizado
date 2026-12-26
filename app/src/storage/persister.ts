// Gravação adiada e em fila: vários toques seguidos viram uma gravação, nunca há duas ao mesmo
// tempo e a última versão sempre vence. `flush` grava já (ao sair do app, antes de exportar).
// O que falha continua pendente e é tentado de novo sozinho, com espera crescente.

export interface Persister<T> {
  schedule(value: T): void;
  /** Tenta gravar o pendente agora. Não rejeita: a falha fica em `failure`. */
  flush(): Promise<void>;
  /**
   * Roda `work` na fila, sozinho: espera a gravação em curso e segura as próximas até acabar. O que
   * for agendado enquanto isso é gravado depois, na última versão. Não chamar `flush` dentro.
   */
  exclusive<R>(work: () => Promise<R>): Promise<R>;
  /** Só dentro de exclusive, quando a transação já incluiu o valor pendente. */
  clearPending(): void;
  readonly pending: boolean;
  /** O erro da última tentativa; null quando ela deu certo. */
  readonly failure: { error: unknown } | null;
}

interface Options {
  delay?: number;
  /** Espera antes da nova tentativa: dobra a cada falha seguida, até `maxRetryDelay`. */
  retryDelay?: number;
  maxRetryDelay?: number;
  onError?: (error: unknown) => void;
  onSaved?: () => void;
}

export function createPersister<T>(write: (value: T) => Promise<void>, options: Options = {}): Persister<T> {
  const { delay = 250, retryDelay = 2000, maxRetryDelay = 30_000 } = options;
  let next: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> = Promise.resolve();
  let failure: { error: unknown } | null = null;
  let failures = 0;

  function drainIn(ms: number) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { void drain(); }, ms);
  }

  async function writePending() {
    while (next) {
      const item: { value: T } = next;
      next = null;
      try {
        await write(item.value);
      } catch (error) {
        // volta para a fila, a não ser que uma versão mais nova já tenha chegado
        next ??= item;
        failure = { error };
        drainIn(Math.min(retryDelay * 2 ** failures++, maxRetryDelay));
        options.onError?.(error);
        return;
      }
      failure = null;
      failures = 0;
      options.onSaved?.();
    }
  }

  function drain(): Promise<void> {
    if (timer) { clearTimeout(timer); timer = null; }
    running = running.then(writePending);
    return running;
  }

  return {
    schedule(value) {
      next = { value };
      drainIn(delay);
    },
    flush: drain,
    clearPending() {
      next = null;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    exclusive(work) {
      const result = running.then(work);
      running = result.then(() => undefined, () => undefined);
      return result;
    },
    get pending() { return next !== null; },
    get failure() { return failure; }
  };
}
