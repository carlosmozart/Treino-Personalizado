// Y20: fotos de progresso. As imagens ficam só no aparelho (storage/photos.ts); aqui, as regras
// puras: poses, agrupar por mês, escolher o par para comparar, o lembrete e o arquivo de cópia.
import { addDays, type DateKey } from './dates';

export type PhotoPose = 'frente' | 'lado' | 'costas' | 'outra';
export const PHOTO_POSES: readonly { id: PhotoPose; label: string }[] = [
  { id: 'frente', label: 'Frente' },
  { id: 'lado', label: 'Lado' },
  { id: 'costas', label: 'Costas' },
  { id: 'outra', label: 'Outra' }
];
export const poseLabel = (p: PhotoPose) => PHOTO_POSES.find(x => x.id === p)?.label ?? 'Outra';

/** O que a galeria sabe de cada foto (a imagem inteira é lida só ao abrir). */
export interface PhotoMeta {
  id: string;
  date: DateKey;
  pose: PhotoPose;
  /** Quando entrou no app (ISO): desempata fotos do mesmo dia. */
  createdAt: string;
  w: number;
  h: number;
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Da mais nova para a mais antiga. */
export const sortPhotos = <T extends PhotoMeta>(list: readonly T[]): T[] =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

/** A galeria por mês, do mais recente: "Dezembro de 2026". */
export function photosByMonth<T extends PhotoMeta>(list: readonly T[]): { month: string; title: string; photos: T[] }[] {
  const out: { month: string; title: string; photos: T[] }[] = [];
  for (const p of sortPhotos(list)) {
    const month = p.date.slice(0, 7);
    let group = out[out.length - 1];
    if (!group || group.month !== month) {
      const m = MONTHS[Number(month.slice(5, 7)) - 1] ?? '';
      group = { month, title: `${m.charAt(0).toUpperCase()}${m.slice(1)} de ${month.slice(0, 4)}`, photos: [] };
      out.push(group);
    }
    group.photos.push(p);
  }
  return out;
}

/**
 * O par para comparar: a mais antiga e a mais nova da mesma pose (a pose com mais fotos ganha);
 * sem duas da mesma pose, as duas extremas.
 */
export function defaultPair<T extends PhotoMeta>(list: readonly T[]): [T, T] | null {
  if (list.length < 2) return null;
  const byPose = new Map<PhotoPose, T[]>();
  for (const p of sortPhotos(list)) byPose.set(p.pose, [...(byPose.get(p.pose) ?? []), p]);
  const best = [...byPose.values()].filter(g => g.length >= 2).sort((a, b) => b.length - a.length)[0];
  const pool = best ?? sortPhotos(list);
  return [pool[pool.length - 1]!, pool[0]!];
}

/** Dias entre duas fotos, para o texto da comparação ("42 dias depois"). */
export function daysBetween(a: DateKey, b: DateKey): number {
  return Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 86_400_000);
}

export const PHOTO_REMINDER_WEEKS = [0, 2, 4, 8] as const;

/** Hora da foto: o lembrete está ligado e a última passou de N semanas (sem foto nenhuma, não cobra). */
export function photoReminderDue(weeks: number | undefined, last: DateKey | null, today: DateKey, snoozedUntil?: DateKey | null): boolean {
  if (!weeks || !last) return false;
  if (snoozedUntil && today < snoozedUntil) return false;
  return addDays(last, weeks * 7) <= today;
}

// ---------- cópia das fotos (arquivo à parte do backup) ----------

export const PHOTOS_FILE_TYPE = 'treino-personalizado/fotos';

export interface PhotosFileItem extends PhotoMeta { data: string }
export interface PhotosFile { type: typeof PHOTOS_FILE_TYPE; version: 1; exportedAt: string; photos: PhotosFileItem[] }

const isDate = (v: unknown): v is DateKey => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const POSES = new Set(PHOTO_POSES.map(p => p.id));

/** Uma foto do arquivo; null se faltar o essencial ou a imagem não for JPEG, PNG ou WebP. */
function parsePhoto(p: unknown): PhotosFileItem | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id || !isDate(o.date) || typeof o.data !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(o.data)) return null;
  return {
    id: o.id, date: o.date, pose: POSES.has(o.pose as PhotoPose) ? (o.pose as PhotoPose) : 'outra',
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : `${o.date}T12:00:00.000Z`,
    w: typeof o.w === 'number' ? o.w : 0, h: typeof o.h === 'number' ? o.h : 0, data: o.data
  };
}

const FILE_END = ']}';

/**
 * O arquivo de cópia, em partes. É um JSON comum (as versões antigas leem), mas com uma foto por
 * linha: assim ele é gravado e lido foto a foto, sem juntar tudo na memória.
 */
export async function* photosFileParts(items: AsyncIterable<PhotosFileItem>, exportedAt: string): AsyncGenerator<string> {
  const header: Omit<PhotosFile, 'photos'> = { type: PHOTOS_FILE_TYPE, version: 1, exportedAt };
  yield `${JSON.stringify(header).slice(0, -1)},"photos":[\n`;
  let first = true;
  for await (const item of items) {
    yield `${first ? '' : ',\n'}${JSON.stringify(item)}`;
    first = false;
  }
  yield `\n${FILE_END}\n`;
}

async function* linesOf(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let rest = '';
  for await (const chunk of chunks) {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop()!;
    yield* lines;
  }
  if (rest) yield rest;
}

/**
 * Lê o arquivo de cópia entregando uma foto por vez; fotos inválidas são puladas. Devolve null se
 * não for uma cópia das fotos; senão, se ela está inteira. Aceita também o formato de uma linha só
 * (até a 3.43).
 */
export async function readPhotosFile(chunks: AsyncIterable<string>, onPhoto: (p: PhotosFileItem) => Promise<void>): Promise<{ complete: boolean } | null> {
  let started = false;
  let complete = false;
  for await (const line of linesOf(chunks)) {
    if (!started) {
      started = true;
      const header = line.endsWith('"photos":[') ? `${line}${FILE_END}` : line;
      let v: { type?: unknown; photos?: unknown } | null;
      try { v = JSON.parse(header) as typeof v; } catch { return null; }
      if (v?.type !== PHOTOS_FILE_TYPE || !Array.isArray(v.photos)) return null;
      if (header !== line) continue;
      for (const p of v.photos) { const photo = parsePhoto(p); if (photo) await onPhoto(photo); }
      return { complete: true };
    }
    if (line.trim() === FILE_END) { complete = true; break; }
    let item: unknown;
    try { item = JSON.parse(line.replace(/,\s*$/, '')); } catch { continue; }
    const photo = parsePhoto(item);
    if (photo) await onPhoto(photo);
  }
  return started ? { complete } : null;
}

export const photosFileName = (today: DateKey) => `treino-fotos-${today}.json`;

// ---------- comparar: zoom e o desenho da imagem compartilhada ----------

/** Zoom da comparação: escala (1 a 4) e deslocamento em px da caixa, a partir do centro. */
export interface PhotoView { scale: number; x: number; y: number }
export const NO_ZOOM: PhotoView = { scale: 1, x: 0, y: 0 };
export const MAX_ZOOM = 4;

/** Mantém o zoom dentro do possível: escala de 1 a 4 e sem deixar sobrar borda vazia. */
export function clampView(v: PhotoView, boxW: number, boxH: number): PhotoView {
  const scale = Math.min(MAX_ZOOM, Math.max(1, v.scale));
  if (scale === 1) return NO_ZOOM;
  const mx = (boxW * (scale - 1)) / 2, my = (boxH * (scale - 1)) / 2;
  return { scale, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) };
}

/**
 * Onde desenhar a imagem numa caixa (como object-fit: cover), com o mesmo zoom da tela.
 * `screenW` é a largura da caixa na tela: o deslocamento é proporcional ao tamanho da caixa.
 */
export function coverRect(imgW: number, imgH: number, box: { x: number; y: number; w: number; h: number }, view: PhotoView, screenW: number) {
  const cover = Math.max(box.w / imgW, box.h / imgH) * view.scale;
  const k = screenW > 0 ? box.w / screenW : 1;
  const w = imgW * cover, h = imgH * cover;
  return { x: box.x + box.w / 2 + view.x * k - w / 2, y: box.y + box.h / 2 + view.y * k - h / 2, w, h };
}
