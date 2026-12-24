// KT12: o ensaio da passagem para o Room no aparelho, com os dados de verdade. Roda junto com o relatório do APK
// de teste. Um de cada vez: reabrir a tela espera o que já está em andamento.
import { APP_DB, loadPrevious, loadRaw, openAppDb } from '../storage/app-db';
import { idbPhotos } from '../storage/photos';
import { rehearse, type CopyBridge, type CopySource, type Rehearsal } from '../storage/rehearsal';
import type { AppData } from '../domain/model';
import { idbConnection } from '../storage/idb';
import { isAndroid } from './platform';

interface DataCopyPlugin { call(o: { method: string; input: string }): Promise<{ value: string }> }

/** Mais que isto e o relatório sai sem esperar; a cópia continua no próximo. */
const LIMIT_MS = 90_000;

function bridge(): CopyBridge | null {
  const p = isAndroid() ? (globalThis as { Capacitor?: { Plugins?: { DataCopy?: DataCopyPlugin } } }).Capacitor?.Plugins?.DataCopy : undefined;
  return p ? { call: async (method, input) => JSON.parse((await p.call({ method, input: JSON.stringify(input) })).value) as unknown } : null;
}

const run = idbConnection(() => openAppDb());
/** Os dados no IndexedDB, só para ler. */
export const idbSource: CopySource = {
  async read() {
    const { data, session } = await run(loadRaw);
    if (!data) throw new Error(`${APP_DB} vazio`);
    return { data: data as AppData, session, previous: await run(loadPrevious) };
  },
  photos: idbPhotos.list,
  full: idbPhotos.full
};

let running: Promise<Rehearsal> | null = null;

/** Null onde não há o banco do Android. `flush`: grava antes o que ainda está só na memória. */
export function rehearseHere(flush: () => Promise<void>): Promise<Rehearsal> | null {
  const native = bridge();
  if (!native) return null;
  running ??= flush().catch(() => undefined).then(() => limited(native)).finally(() => { running = null; });
  return running;
}

/** Uma ponte que nunca responde não pode prender o relatório. */
function limited(native: CopyBridge): Promise<Rehearsal> {
  const stop = new AbortController();
  const late = new Promise<never>((_, reject) => { stop.signal.addEventListener('abort', () => reject(stop.signal.reason)); });
  late.catch(() => undefined);
  const timer = setTimeout(() => stop.abort(), LIMIT_MS);
  return rehearse({ call: (m, i) => Promise.race([native.call(m, i), late]) }, idbSource, new Date(), { signal: stop.signal }).finally(() => clearTimeout(timer));
}
