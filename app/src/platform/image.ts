// Y20: reduz a foto antes de guardar (uma foto de celular tem 3 a 6 MB; reduzida, uns 200 KB).

/** Desenha a imagem numa tela com o lado maior em `maxSide` e devolve um JPEG. */
export async function resizeImage(source: Blob, maxSide: number, quality = 0.85): Promise<{ blob: Blob; w: number; h: number }> {
  // createImageBitmap já gira conforme o EXIF (foto tirada em pé continua em pé)
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Não foi possível ler a foto.'))), 'image/jpeg', quality));
  return { blob, w, h };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}
