// KT13: as fotos quando a base é o Room. As imagens são arquivos do app, lidos e gravados pela ponte.
import type { PhotoMeta } from '../domain/photos';
import { readImage, sendImage, type Call } from './image-blocks';
import type { PhotoStorage, StoredPhoto } from './photos';
import type { CopyBridge } from './rehearsal';

interface Image { size: number; type: string }
interface Row { id: string; meta: Omit<PhotoMeta, 'id'>; full: Image | null; thumb: Image | null }

export function nativePhotos(bridge: CopyBridge): PhotoStorage {
  const call: Call = <T>(method: string, input: object = {}) => bridge.call(method, input) as Promise<T>;
  const rows = () => call<Row[]>('photoList');
  return {
    async list() {
      const out: StoredPhoto[] = [];
      for (const { id, meta, thumb } of await rows()) out.push({ ...meta, id, thumb: thumb ? await readImage(call, id, 'thumb', thumb) : new Blob() });
      return out;
    },
    async full(id) {
      const image = (await rows()).find(r => r.id === id)?.full;
      return image ? readImage(call, id, 'full', image) : undefined;
    },
    async put({ thumb, ...meta }, full) {
      const { id } = meta;
      await call('photo', { id, meta, full: await sendImage(call, id, 'full', full), thumb: await sendImage(call, id, 'thumb', thumb) });
    },
    async update({ thumb: _thumb, ...meta }) { await call('photoMeta', { id: meta.id, meta }); },
    async remove(id) { await call('photoDelete', { id }); }
  };
}
