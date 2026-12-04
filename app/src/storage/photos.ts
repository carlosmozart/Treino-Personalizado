// Y20: fotos de progresso num banco só delas, neste aparelho. Ficam fora dos dados do app (e da
// junção e do backup comum): a galeria lê as miniaturas; a foto inteira, só ao abrir.
import { create } from 'zustand';
import { sortPhotos, type PhotoMeta, type PhotoPose } from '../domain/photos';
import type { DateKey } from '../domain/dates';
import { idbDelete, idbGet, idbGetAll, idbPut, openDb } from './idb';
import { resizeImage } from '../platform/image';

const DB = 'tp-fotos';
const META = 'meta';
const FULL = 'full';
const LAST_KEY = 'tp-ultima-foto';

export interface StoredPhoto extends PhotoMeta { thumb: Blob }

let dbPromise: Promise<IDBDatabase> | null = null;
const db = () => (dbPromise ??= openDb(DB, 1, d => {
  if (!d.objectStoreNames.contains(META)) d.createObjectStore(META);
  if (!d.objectStoreNames.contains(FULL)) d.createObjectStore(FULL);
}));

/** A data da foto mais nova, guardada à parte para o lembrete do Início ler sem abrir o banco. */
export function lastPhotoDate(): DateKey | null {
  try { return localStorage.getItem(LAST_KEY); } catch { return null; }
}
function rememberLast(list: readonly PhotoMeta[]) {
  const last = sortPhotos(list)[0]?.date;
  try { if (last) localStorage.setItem(LAST_KEY, last); else localStorage.removeItem(LAST_KEY); } catch { /* sem armazenamento */ }
}

interface PhotosState {
  photos: StoredPhoto[];
  loaded: boolean;
  load(): Promise<void>;
  /** Reduz e guarda; devolve quantas entraram. */
  add(files: readonly Blob[], pose: PhotoPose, dateOf: (file: Blob) => DateKey): Promise<number>;
  /** Uma foto já pronta (da cópia em arquivo): pula se o id já existe. */
  importOne(meta: PhotoMeta, full: Blob): Promise<boolean>;
  update(id: string, patch: Partial<Pick<PhotoMeta, 'date' | 'pose'>>): Promise<void>;
  remove(id: string): Promise<void>;
  full(id: string): Promise<Blob | undefined>;
}

export const usePhotos = create<PhotosState>((set, get) => ({
  photos: [],
  loaded: false,
  async load() {
    const list = await idbGetAll<StoredPhoto>(await db(), META);
    set({ photos: sortPhotos(list), loaded: true });
    rememberLast(list);
  },
  async add(files, pose, dateOf) {
    const d = await db();
    const added: StoredPhoto[] = [];
    for (const file of files) {
      const full = await resizeImage(file, 1280);
      const thumb = await resizeImage(full.blob, 320, 0.8);
      const meta: StoredPhoto = { id: crypto.randomUUID(), date: dateOf(file), pose, createdAt: new Date().toISOString(), w: full.w, h: full.h, thumb: thumb.blob };
      await idbPut(d, FULL, meta.id, full.blob);
      await idbPut(d, META, meta.id, meta);
      added.push(meta);
    }
    const photos = sortPhotos([...get().photos, ...added]);
    set({ photos });
    rememberLast(photos);
    return added.length;
  },
  async importOne(meta, fullBlob) {
    if (get().photos.some(p => p.id === meta.id)) return false;
    const d = await db();
    const sized = await resizeImage(fullBlob, 1280);
    const thumb = await resizeImage(sized.blob, 320, 0.8);
    const stored: StoredPhoto = { ...meta, w: sized.w, h: sized.h, thumb: thumb.blob };
    await idbPut(d, FULL, meta.id, sized.blob);
    await idbPut(d, META, meta.id, stored);
    const photos = sortPhotos([...get().photos, stored]);
    set({ photos });
    rememberLast(photos);
    return true;
  },
  async update(id, patch) {
    const current = get().photos.find(p => p.id === id);
    if (!current) return;
    const next = { ...current, ...patch };
    await idbPut(await db(), META, id, next);
    const photos = sortPhotos(get().photos.map(p => (p.id === id ? next : p)));
    set({ photos });
    rememberLast(photos);
  },
  async remove(id) {
    const d = await db();
    await idbDelete(d, META, id);
    await idbDelete(d, FULL, id);
    const photos = get().photos.filter(p => p.id !== id);
    set({ photos });
    rememberLast(photos);
  },
  async full(id) {
    return idbGet<Blob>(await db(), FULL, id);
  }
}));
