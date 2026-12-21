import { expect, test } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { openAppDb } from './app-db';
import { idbConnection } from './idb';
import { idbRepository } from './repository';
import { sampleData } from '../domain/testing';

test('se a primeira abertura falha, a próxima gravação abre o banco de novo', async () => {
  const idb = new IDBFactory();
  let opens = 0;
  const run = idbConnection(() => (++opens === 1 ? Promise.reject(new Error('banco ocupado')) : openAppDb(idb)));
  await expect(run(async () => 'ok')).rejects.toThrow('banco ocupado');
  await expect(run(async () => 'ok')).resolves.toBe('ok');
  await run(async () => 'ok');
  expect(opens).toBe(2); // a conexão boa é reaproveitada
});

test('se o sistema fecha a conexão, a gravação reabre o banco e termina', async () => {
  const idb = new IDBFactory();
  const conns: IDBDatabase[] = [];
  const open = idb.open.bind(idb);
  idb.open = (...args: Parameters<IDBFactory['open']>) => {
    const request = open(...args);
    request.addEventListener('success', () => conns.push(request.result));
    return request;
  };
  const repo = idbRepository(idb);
  await repo.saveData(sampleData());
  conns[0]!.close();
  await repo.saveData(sampleData());
  expect(conns).toHaveLength(2);
});
