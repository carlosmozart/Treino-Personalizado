// Ajudantes mínimos de IndexedDB com Promises.

export function openDb(name: string, version: number, upgrade: (db: IDBDatabase) => void, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, version);
    request.onupgradeneeded = () => upgrade(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Executa uma operação no banco, com a conexão reaproveitada entre as chamadas. */
export type IdbRunner = <T>(work: (db: IDBDatabase) => Promise<T>) => Promise<T>;

/**
 * Conexão aberta no primeiro uso (criar não toca no IndexedDB) e refeita quando se perde: se a
 * abertura falha ou o sistema fecha o banco, a próxima operação abre de novo.
 */
export function idbConnection(openConnection: () => Promise<IDBDatabase>): IdbRunner {
  let current: Promise<IDBDatabase> | null = null;
  const connect = () => {
    if (current) return current;
    const opening: Promise<IDBDatabase> = openConnection().then(db => {
      const forget = () => { if (current === opening) current = null; };
      db.onversionchange = () => { db.close(); forget(); };
      db.onclose = forget;
      return db;
    });
    current = opening;
    opening.catch(() => { if (current === opening) current = null; });
    return opening;
  };
  return async work => {
    const used = connect();
    const db = await used;
    try {
      return await work(db);
    } catch (error) {
      // a conexão pode ter sido a causa: a próxima operação usa outra
      if (current === used) current = null;
      db.close();
      // fechada antes de começar: nada foi gravado, dá para repetir já
      if ((error as { name?: string } | null)?.name === 'InvalidStateError') return work(await connect());
      throw error;
    }
  };
}

export function idbGet<T>(db: IDBDatabase, store: string, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store, 'readonly').objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  });
}

export function idbPut(db: IDBDatabase, store: string, key: IDBValidKey, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Verdadeiro se o banco existe, sem criá-lo (abrir um banco inexistente o criaria vazio). */
export async function dbExists(name: string, factory: IDBFactory = indexedDB): Promise<boolean> {
  if (typeof factory.databases === 'function') {
    const list = await factory.databases();
    return list.some(db => db.name === name);
  }
  return true; // sem como listar: quem chama trata o banco vazio
}

export function idbDelete(db: IDBDatabase, store: string, key: IDBValidKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Todos os valores de um armazém (na ordem das chaves). */
export function idbGetAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store, 'readonly').objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  });
}
