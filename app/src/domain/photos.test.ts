// Y20: fotos de progresso (regras puras).
import { describe, expect, it } from 'vitest';
import { clampView, coverRect, daysBetween, defaultPair, NO_ZOOM, photoReminderDue, photosByMonth, photosFileParts, PHOTOS_FILE_TYPE, readPhotosFile, type PhotoMeta, type PhotosFileItem } from './photos';

const p = (id: string, date: string, pose: PhotoMeta['pose'] = 'frente'): PhotoMeta => ({ id, date, pose, createdAt: `${date}T10:00:00.000Z`, w: 960, h: 1280 });

async function* from<T>(list: readonly T[]) { yield* list; }
async function read(text: string, size = text.length || 1) {
  const items: PhotosFileItem[] = [];
  const chunks = Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, (i + 1) * size));
  const result = await readPhotosFile(from(chunks), async x => { items.push(x); });
  return { items, result };
}

describe('fotos de progresso', () => {
  it('galeria por mês, da mais nova para a mais antiga', () => {
    const groups = photosByMonth([p('a', '2026-10-03'), p('b', '2026-12-01'), p('c', '2026-12-20')]);
    expect(groups.map(g => g.title)).toEqual(['Dezembro de 2026', 'Outubro de 2026']);
    expect(groups[0]!.photos.map(x => x.id)).toEqual(['c', 'b']);
  });

  it('para comparar: a mais antiga e a mais nova da pose com mais fotos', () => {
    const pair = defaultPair([p('f1', '2026-09-01'), p('l1', '2026-08-01', 'lado'), p('f2', '2026-10-01'), p('f3', '2026-11-01')]);
    expect(pair?.map(x => x.id)).toEqual(['f1', 'f3']);
    // sem duas da mesma pose, as duas pontas
    expect(defaultPair([p('a', '2026-09-01', 'frente'), p('b', '2026-10-01', 'lado')])?.map(x => x.id)).toEqual(['a', 'b']);
    expect(defaultPair([p('a', '2026-09-01')])).toBeNull();
    expect(daysBetween('2026-11-01', '2026-12-13')).toBe(42);
  });

  it('lembrete: ligado, com foto, depois de N semanas, e respeitando o "daqui a uma semana"', () => {
    expect(photoReminderDue(4, '2026-11-01', '2026-11-28')).toBe(false);
    expect(photoReminderDue(4, '2026-11-01', '2026-11-29')).toBe(true);
    expect(photoReminderDue(0, '2026-01-01', '2026-11-29')).toBe(false);
    expect(photoReminderDue(4, null, '2026-11-29')).toBe(false);
    expect(photoReminderDue(4, '2026-11-01', '2026-11-29', '2026-12-06')).toBe(false);
  });

  it('a cópia em arquivo: só o que é válido', async () => {
    const file = { type: PHOTOS_FILE_TYPE, version: 1, photos: [
      { ...p('a', '2026-11-01'), data: 'data:image/jpeg;base64,AAAA' },
      { ...p('b', '2026-11-02'), pose: 'xyz', data: 'data:image/png;base64,BBBB' },
      { id: 'c', date: 'ontem', data: 'data:image/jpeg;base64,CCCC' },
      { ...p('d', '2026-11-03'), data: 'data:text/html;base64,DDDD' }
    ] };
    const { items, result } = await read(JSON.stringify(file)); // uma linha só: o formato até a 3.43
    expect(result).toEqual({ complete: true });
    expect(items.map(x => x.id)).toEqual(['a', 'b']);
    expect(items[1]!.pose).toBe('outra');
    expect((await read('{"type":"outro"}')).result).toBeNull();
    expect((await read('não é json')).result).toBeNull();
    expect((await read('')).result).toBeNull();
  });

  it('a cópia é um JSON comum, lida foto a foto com qualquer corte, e avisa quando veio pela metade', async () => {
    const photos: PhotosFileItem[] = ['a', 'b', 'c'].map(id => ({ ...p(id, '2026-11-01'), data: `data:image/jpeg;base64,${id.repeat(8)}` }));
    let text = '';
    for await (const part of photosFileParts(from(photos), '2026-12-21T10:00:00.000Z')) text += part;
    expect(JSON.parse(text)).toEqual({ type: PHOTOS_FILE_TYPE, version: 1, exportedAt: '2026-12-21T10:00:00.000Z', photos });
    expect(await read(text, 7)).toEqual({ items: photos, result: { complete: true } });
    // cortado no meio da última foto: ficam as duas inteiras
    expect(await read(text.slice(0, text.indexOf('cccc')))).toEqual({ items: photos.slice(0, 2), result: { complete: false } });
    let empty = '';
    for await (const part of photosFileParts(from([]), 'x')) empty += part;
    expect(JSON.parse(empty).photos).toEqual([]);
  });

  it('zoom: de 1 a 4 vezes, sem sobrar borda vazia; sem zoom, sem deslocamento', () => {
    expect(clampView({ scale: 0.5, x: 30, y: 30 }, 200, 300)).toEqual(NO_ZOOM);
    expect(clampView({ scale: 9, x: 0, y: 0 }, 200, 300).scale).toBe(4);
    expect(clampView({ scale: 2, x: 500, y: -500 }, 200, 300)).toEqual({ scale: 2, x: 100, y: -150 });
  });

  it('a imagem compartilhada mostra o mesmo corte da tela', () => {
    const box = { x: 0, y: 0, w: 540, h: 720 };
    // foto 3:4 numa caixa 3:4: sem zoom, cobre a caixa exatamente
    expect(coverRect(960, 1280, box, NO_ZOOM, 270)).toEqual({ x: 0, y: 0, w: 540, h: 720 });
    // zoom 2 e 10 px para a direita numa caixa da tela com metade da largura: 20 px na imagem
    expect(coverRect(960, 1280, box, { scale: 2, x: 10, y: 0 }, 270)).toEqual({ x: -250, y: -360, w: 1080, h: 1440 });
  });
});
