// As imagens entre a página e o Android: blocos em base64, conferidos pelo SHA-256 no fim.
export type Call = <T>(method: string, input?: object) => Promise<T>;
export interface StoredImage { size: number; sha: string; type: string }

/** Tamanho de um bloco, antes do base64. */
export const PHOTO_BLOCK = 256 * 1024;

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(n => n.toString(16).padStart(2, '0')).join('');
export const sha256 = async (bytes: BufferSource) => hex(await crypto.subtle.digest('SHA-256', bytes));

function base64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/** Manda a imagem em blocos, a não ser que `have` já seja ela. */
export async function sendImage(call: Call, id: string, kind: 'full' | 'thumb', blob: Blob, block = PHOTO_BLOCK, have?: (image: StoredImage) => boolean): Promise<StoredImage> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const image = { size: bytes.length, sha: await sha256(bytes), type: blob.type };
  if (have?.(image)) return image;
  for (let offset = 0; offset < bytes.length || offset === 0; offset += block) await call('photoBlock', { id, kind, offset, data: base64(bytes.subarray(offset, offset + block)) });
  return image;
}

export async function readImage(call: Call, id: string, kind: 'full' | 'thumb', { size, type }: { size: number; type: string }): Promise<Blob> {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let offset = 0; offset < size;) {
    const text = atob((await call<{ data: string }>('photoRead', { id, kind, offset })).data);
    if (!text.length) throw new Error('A imagem está incompleta.');
    parts.push(Uint8Array.from(text, c => c.charCodeAt(0)));
    offset += text.length;
  }
  return new Blob(parts, { type });
}
