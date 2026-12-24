import { describe, expect, it, vi } from 'vitest';
import contract from './fixtures/native-bridge.json' with { type: 'json' };
import { askBase, CONTRACT, NATIVE_BASE_ERROR, parseDescription, requestSwitch, startAttempt } from './native-core';
import { changeFilter, ERROR_CODES, sendOperation, type OperationRequest, type OperationResult } from './native-operation';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const answer = (over: object = {}) => async () => ({ ...contract.describe, ...over });
const blocked = new RegExp(`^${NATIVE_BASE_ERROR}`);

describe('contrato com o Kotlin (o mesmo arquivo do teste BridgeContractTest)', () => {
  it('versão, nomes e exemplo batem', () => {
    expect(CONTRACT).toBe(contract.contract);
    expect(ERROR_CODES).toEqual(contract.errorCodes);
    for (const base of contract.bases) expect(parseDescription({ ...contract.describe, base })).not.toBeNull();
    for (const migration of contract.migrations) expect(parseDescription({ ...contract.describe, migration })).not.toBeNull();
    for (const bad of [null, 'x', {}, { ...contract.describe, base: 'sqlite' }, { ...contract.describe, revision: -1 }, { ...contract.describe, features: [1] }]) expect(parseDescription(bad)).toBeNull();
  });
});

describe('quem pode abrir os dados', () => {
  it('na web não pergunta; no Android, segue com a base no IndexedDB', async () => {
    const onProblem = vi.fn();
    expect(await askBase({ describe: null, storage: memory(), onProblem })).toBe('indexeddb');
    expect(await askBase({ describe: answer(), storage: memory(), onProblem })).toBe('indexeddb');
    expect(onProblem).not.toHaveBeenCalled();
  });

  it('contrato mais novo ou mais velho que o da página: recuperação', async () => {
    const deps = { storage: memory(), onProblem: vi.fn() };
    await expect(askBase({ ...deps, describe: answer({ minContract: 2, contract: 3 }) })).rejects.toThrow(blocked);
    await expect(askBase({ ...deps, describe: answer({ minContract: 0, contract: 0 }) })).rejects.toThrow(blocked);
  });

  it('sem resposta, segue enquanto nunca houve Room e registra o problema', async () => {
    for (const describe of [async () => { throw new Error('caiu'); }, async () => ({}), () => new Promise(() => undefined)]) {
      const onProblem = vi.fn();
      expect(await askBase({ describe, storage: memory(), onProblem, timeoutMs: 10 })).toBe('indexeddb');
      expect(onProblem).toHaveBeenCalledOnce();
    }
  });

  it('sem resposta com a troca só pedida, segue; com ela já começada, ninguém abre nada', async () => {
    const storage = memory(), describe = async () => { throw new Error('caiu'); };
    requestSwitch(storage);
    expect(await askBase({ describe, storage, onProblem: vi.fn() })).toBe('indexeddb');
    startAttempt(storage);
    await expect(askBase({ describe, storage, onProblem: vi.fn() })).rejects.toMatchObject({ state: 'unknown' });
  });

  it('depois do Room, nada libera o IndexedDB: nem a ponte caída, nem o banco sumido', async () => {
    const storage = memory(), onProblem = vi.fn();
    expect(await askBase({ describe: answer({ base: 'room', migration: 'done' }), storage, onProblem })).toBe('room');
    await expect(askBase({ describe: async () => { throw new Error('caiu'); }, storage, onProblem })).rejects.toMatchObject({ state: 'unknown' });
    await expect(askBase({ describe: answer(), storage, onProblem })).rejects.toMatchObject({ state: 'failed' });
    await expect(askBase({ describe: answer({ base: 'room', migration: 'failed', reason: 'o banco não abriu' }), storage: memory(), onProblem })).rejects.toThrow('o banco não abriu');
    expect(onProblem).not.toHaveBeenCalled();
  });
});

describe('pedido de gravação', () => {
  const request: OperationRequest = { name: 'workout.finish', version: 1, attemptId: 'tentativa-0001', expectedRevision: 7, input: {} };
  const done: OperationResult = { ok: true, attemptId: request.attemptId, revision: 8 };
  const lost = async () => { throw new Error('sem resposta'); };

  it('resposta perdida: acha o que já foi gravado, sem mandar de novo', async () => {
    const send = vi.fn(lost), find = vi.fn(async () => done);
    expect(await sendOperation({ send, find }, request)).toEqual(done);
    expect(send).toHaveBeenCalledOnce();
  });

  it('pedido que nunca chegou: manda de novo com o mesmo id', async () => {
    const send = vi.fn<(r: OperationRequest) => Promise<OperationResult>>().mockRejectedValueOnce(new Error('caiu')).mockResolvedValueOnce(done);
    expect(await sendOperation({ send, find: async () => null }, request)).toEqual(done);
    expect(send.mock.calls.map(c => c[0].attemptId)).toEqual([request.attemptId, request.attemptId]);
  });

  it('erro tratado volta como veio; ponte fora do ar fica como desconhecido', async () => {
    const conflict: OperationResult = { ok: false, attemptId: request.attemptId, code: 'CONFLICT', revision: 9 };
    expect(await sendOperation({ send: async () => conflict, find: lost }, request)).toEqual(conflict);
    expect(await sendOperation({ send: lost, find: lost }, request)).toMatchObject({ ok: false, code: 'unknown' });
    expect(await sendOperation({ send: lost, find: async () => null }, request)).toMatchObject({ ok: false, code: 'unknown' });
  });

  it('mudança repetida ou atrasada é descartada', () => {
    const seen: number[] = [];
    const push = changeFilter(5, c => seen.push(c.revision));
    for (const revision of [5, 6, 6, 4, 8]) push({ route: 'historico', ids: ['w1'], revision });
    expect(seen).toEqual([6, 8]);
  });
});
