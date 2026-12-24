// KT10: como a página pede uma gravação ao Kotlin. O pedido leva um id de tentativa; se a resposta se
// perder, a página pergunta por esse id antes de mandar de novo, para nada ser gravado duas vezes.
// As operações chegam com o Room (KT11); o outro lado das regras está em Operations.kt.
export const ERROR_CODES = ['UNSUPPORTED_VERSION', 'BAD_INPUT', 'PERMISSION_DENIED', 'UNAVAILABLE', 'CONFLICT', 'NO_SPACE', 'CANCELLED', 'INTERNAL', 'DRAFT_CONFLICT'] as const;
/** `CONFLICT`: a revisão mudou. `DRAFT_CONFLICT`: o rascunho gravado é de outro treino. */
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface OperationRequest {
  name: string;
  version: number;
  attemptId: string;
  /** A revisão que a tela via ao pedir. */
  expectedRevision: number;
  input: unknown;
}

export type OperationResult =
  | { ok: true; attemptId: string; revision: number }
  /** `revision`: a atual, para buscar de novo depois de um conflito. */
  | { ok: false; attemptId: string; code: ErrorCode; revision: number };

export interface OperationTransport {
  send(request: OperationRequest): Promise<OperationResult>;
  /** O resultado de um pedido já recebido, ou null se ele nunca chegou. */
  find(attemptId: string): Promise<OperationResult | null>;
}

/** 'unknown': não dá para saber se foi gravado. A tela avisa e tenta depois; nunca grava por conta própria. */
export type SendOutcome = OperationResult | { ok: false; attemptId: string; code: 'unknown' };

export async function sendOperation(transport: OperationTransport, request: OperationRequest): Promise<SendOutcome> {
  for (let i = 0; i < 2; i++) {
    try { return await transport.send(request); } catch { /* resposta perdida: pergunta antes de repetir */ }
    try {
      const done = await transport.find(request.attemptId);
      if (done) return done;
    } catch { break; }
  }
  return { ok: false, attemptId: request.attemptId, code: 'unknown' };
}

/** Uma tela nativa mudou os dados: a rota, o que mudou e a revisão em que ficou. */
export interface DataChange { route: string; ids: string[]; revision: number }

/** Passa cada mudança uma vez, e só as mais novas que a última vista (evento repetido ou atrasado some). */
export function changeFilter(revision: number, onChange: (c: DataChange) => void): (c: DataChange) => void {
  let seen = revision;
  return c => { if (c.revision > seen) { seen = c.revision; onChange(c); } };
}
