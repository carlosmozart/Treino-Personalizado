// KT12: o ensaio da passagem para o Room. Lê a base que vale (IndexedDB) sem mudar nada nela, leva uma cópia
// para um banco do Android, fecha, reabre e compara tudo. No ensaio, apaga a cópia e a base do app não muda; na
// troca (KT13, active-base.ts), a cópia igual passa a ser a base.
import { backupFileProblem, buildBackup, readBackup } from '../domain/backup';
import { restoreBackup } from '../domain/profile-view';
import { emptyAppData, type AppData } from '../domain/model';
import type { PhotoMeta } from '../domain/photos';
import { sendOperation, type OperationRequest, type OperationResult } from '../platform/native-operation';
import type { PreviousData } from './app-db';
import { PHOTO_BLOCK, sendImage, sha256, type Call, type StoredImage } from './image-blocks';
import { CATEGORIES, diffData, joinRecords, splitParts, type DataRecord, type RecordChange } from './records';
import { dataDifferences, derivedDifferences, differentPaths, tableTotals, type TableTotals } from './rehearsal-check';
import type { HistoryCursor, RecordPage, WorkoutSummary } from './room-repository';

/** DataCopy, no Kotlin. Lança com `code` (os de ERROR_CODES) quando o Android recusa. */
export interface CopyBridge { call(method: string, input: object): Promise<unknown> }

/** A origem, só para ler. */
export interface CopySource {
  read(): Promise<{ data: AppData; session: unknown; previous: PreviousData | null }>;
  photos(): Promise<(PhotoMeta & { thumb: Blob })[]>;
  full(id: string): Promise<Blob | undefined>;
}

export interface Rehearsal {
  outcome: 'same' | 'different' | 'failed';
  /** Por que falhou, sem dados da pessoa. */
  reason?: string;
  generation?: string;
  schema?: number;
  resumed: boolean;
  /** Quantas vezes recomeçou porque a origem mudou. */
  restarts: number;
  ms: number;
  /** Lotes por categoria. */
  parts: Record<string, number>;
  photos: number;
  peakBytes: number;
  reopened: boolean;
  /** Barram a troca de banco. */
  differences: string[];
  /** Explicadas: já eram assim na origem. */
  notes: string[];
}

interface CopiedPhoto { id: string; meta: object; full: StoredImage | null; thumb: StoredImage | null }

const MAX_RESTARTS = 2;
const PAGE = 100;

class SourceChanged extends Error {}

const metaOf = ({ thumb: _thumb, ...meta }: PhotoMeta & { thumb: Blob }): PhotoMeta => meta;

/** Tudo o que será copiado, com um resumo que muda se qualquer parte mudar. */
async function snapshot(source: CopySource) {
  const { data, session, previous } = await source.read();
  const photos = await source.photos();
  const text = JSON.stringify([data, session ?? null, previous, photos.map(p => [metaOf(p), p.thumb.size])]);
  return { data, session: session ?? null, previous, photos, id: await sha256(new TextEncoder().encode(text)), chars: text.length };
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;

const CODES: Record<string, string> = {
  NO_SPACE: 'falta espaço no aparelho', UNAVAILABLE: 'o banco do Android não abriu', BAD_INPUT: 'o Android recusou um lote',
  CONFLICT: 'a cópia mudou no meio do ensaio', unknown: 'o Android não respondeu', INTERNAL: 'falha dentro do Android'
};
export const failureReason = (e: unknown) => {
  const { code, name } = (e ?? {}) as { code?: string; name?: string };
  return (code && CODES[code]) || `parou (${name ?? 'erro'})`;
};
const refused = (code: string) => Object.assign(new Error(code), { code });

export interface RehearseOptions {
  signal?: AbortSignal;
  block?: number;
  /** Com a cópia igual, em vez de apagá-la: faz dela a base. Lançar aqui é não saber se valeu. */
  keep?: (generation: string) => Promise<void>;
}

/**
 * Faz o ensaio inteiro. Nunca lança: a falha vira evidência. Interrompido (`signal`, app fechado, ponte
 * fora do ar), a cópia fica pela metade e o próximo ensaio continua dela.
 */
export async function rehearse(bridge: CopyBridge, source: CopySource, now: Date, { signal, block = PHOTO_BLOCK, keep }: RehearseOptions = {}): Promise<Rehearsal> {
  const started = performance.now();
  const out: Rehearsal = { outcome: 'failed', resumed: false, restarts: 0, ms: 0, parts: {}, photos: 0, peakBytes: 0, reopened: false, differences: [], notes: [] };
  try {
    for (;;) {
      try { await copyAndCheck(bridge, source, now, out, block, signal); break; }
      catch (e) {
        if (!(e instanceof SourceChanged)) throw e;
        if (out.restarts === MAX_RESTARTS) { await bridge.call('end', {}); out.reason = 'os dados não pararam de mudar'; break; }
        Object.assign(out, { restarts: out.restarts + 1, parts: {}, photos: 0, reopened: false, differences: [], notes: [] });
      }
    }
    if (!out.reason) {
      out.outcome = out.differences.length ? 'different' : 'same';
      if (keep && out.outcome === 'same') await keep(out.generation!);
      else await bridge.call('end', {});
    }
  } catch (e) {
    out.outcome = 'failed';
    out.reason = signal?.aborted ? 'passou do tempo; o próximo relatório continua de onde parou' : failureReason(e);
    // sem espaço, a cópia pela metade só atrapalha
    if ((e as { code?: string } | null)?.code === 'NO_SPACE') await bridge.call('end', {}).catch(() => undefined);
  }
  out.ms = Math.round(performance.now() - started);
  return out;
}

async function copyAndCheck(bridge: CopyBridge, source: CopySource, now: Date, out: Rehearsal, block: number, signal?: AbortSignal) {
  const from = await snapshot(source);
  // o banco ocupa menos que o texto, mas os lotes esperam nele até a gravação: conta duas vezes, mais as imagens
  const imageBytes = from.photos.reduce((n, p) => n + p.thumb.size, 0) * 12;
  const run = await bridge.call('begin', { source: from.id, bytes: from.chars * 4 + imageBytes }) as { generation: string; schema: number; resumed: boolean };
  out.generation = run.generation; out.schema = run.schema; out.resumed ||= run.resumed;
  const call = <T>(method: string, input: object = {}) => {
    signal?.throwIfAborted();
    return bridge.call(method, { ...input, generation: run.generation }) as Promise<T>;
  };
  await copyData(call, run.generation, from, out);
  const stored = await copyPhotos(call, source, from, out, block);
  await check(call, from, stored, now, out);
  if ((await snapshot(source)).id !== from.id) throw new SourceChanged();
}

async function copyData(call: Call, generation: string, from: Snapshot, out: Rehearsal) {
  let revision = 0;
  /** Cada pedido tem sempre o mesmo id nesta geração: refeito depois de uma queda, não grava de novo. */
  const send = async (key: string, name: string, input: object, changes: RecordChange[]) => {
    const attemptId = `${generation}-${key}`;
    const lots = CATEGORIES.map(c => changes.filter(x => x.c === c)).filter(list => list.length).flatMap(list => splitParts(list));
    for (const lot of lots) out.parts[lot[0]!.c] = (out.parts[lot[0]!.c] ?? 0) + 1;
    const known = await call<OperationResult | null>('find', { attemptId });
    if (known?.ok) { revision = known.revision; return; }
    if (lots.length) {
      const have = new Set(await call<number[]>('staged', { batchId: attemptId }));
      for (const [part, list] of lots.entries()) if (!have.has(part)) await call('stage', { batchId: attemptId, part, changes: list });
    }
    const request: OperationRequest = { name, version: 1, attemptId, expectedRevision: revision, input: { ...input, ...(lots.length ? { batchId: attemptId, parts: lots.length } : {}) } };
    const result = await sendOperation({ send: r => call('send', r), find: id => call('find', { attemptId: id }) }, request);
    if (!result.ok) throw refused(result.code);
    revision = result.revision;
  };
  // os dados de antes da última restauração entram primeiro, e a troca os guarda como o app faria
  if (from.previous) {
    await send('antes', 'data.apply', {}, diffData(null, from.previous.data));
    await send('dados', 'data.replace', { at: from.previous.at }, diffData(null, from.data));
  } else await send('dados', 'data.apply', {}, diffData(null, from.data));
  if (from.session) await send('rascunho', 'draft.save', { session: from.session }, []);
}

/** Copia as imagens em blocos e devolve o que cada foto tem na origem. */
async function copyPhotos(call: Call, source: CopySource, from: Snapshot, out: Rehearsal, block: number): Promise<Map<string, CopiedPhoto>> {
  const expected = new Map<string, CopiedPhoto>();
  if (!from.photos.length) return expected;
  const done = new Map((await call<CopiedPhoto[]>('photos')).map(p => [p.id, p]));
  let missing = 0;
  for (const photo of from.photos) {
    const { id } = photo, already = done.get(id);
    const put = async (kind: 'full' | 'thumb', blob: Blob | undefined): Promise<StoredImage | null> => {
      if (!blob) return null;
      return sendImage(call, id, kind, blob, block, image => !!already && !differentPaths(already[kind], image).length);
    };
    const full = await put('full', await source.full(id)), thumb = await put('thumb', photo.thumb);
    if (!full) missing++;
    const item: CopiedPhoto = { id, meta: metaOf(photo), full, thumb };
    if (!already || differentPaths(already, item).length) await call('photo', { id, meta: item.meta, ...(full ? { full } : {}), ...(thumb ? { thumb } : {}) });
    expected.set(id, item);
  }
  out.photos = from.photos.length;
  if (missing) out.notes.push(`${missing} ${missing === 1 ? 'foto já estava' : 'fotos já estavam'} sem a imagem grande na origem`);
  return expected;
}

async function check(call: Call, from: Snapshot, photos: Map<string, CopiedPhoto>, now: Date, out: Rehearsal) {
  const bad = out.differences;
  const totals = await call<TableTotals & { integrity: string; references: boolean; peakBytes: number }>('check');
  out.reopened = true;
  out.peakBytes = totals.peakBytes;
  if (totals.integrity !== 'ok') bad.push('integridade do banco');
  if (!totals.references) bad.push('ligações entre as tabelas');
  const want = tableTotals(from.data);
  for (const [key, name] of [['workouts', 'treinos'], ['exercises', 'exercícios'], ['sets', 'séries'], ['volumeG', 'volume']] as const)
    if (totals[key] !== want[key]) bad.push(`tabelas: ${name}`);

  const copy = await readAll(cursor => call<RecordPage>('page', { cursor, limit: PAGE }));
  if (!copy) { bad.push('os dados não estão na cópia'); return; }
  bad.push(...dataDifferences(from.data, copy), ...derivedDifferences(from.data, copy, now));
  if (differentPaths(from.session, (await call<{ session: unknown }>('draft')).session).length) bad.push('treino em andamento');

  let at: string | null = null;
  const previous = await readAll(async cursor => {
    const page = await call<{ at: string; records: DataRecord[]; next: string | null } | null>('previous', { cursor });
    at = page?.at ?? null;
    return page ?? { records: [], next: null };
  });
  if (!from.previous !== !previous || (from.previous && previous && (at !== from.previous.at || dataDifferences(from.previous.data, previous).length))) bad.push('dados de antes da restauração');

  // o histórico pela consulta que as telas nativas vão usar
  const listed: string[] = [];
  let before: HistoryCursor | null = null;
  do {
    const page: { items: WorkoutSummary[]; next: HistoryCursor | null } = await call('workouts', { before, limit: PAGE });
    listed.push(...page.items.map(w => `${w.id}|${w.date}|${w.exercises}|${w.sets}`));
    before = page.next;
  } while (before);
  const history = from.data.workouts.map(w => `${w.id}|${w.date}|${w.entries.length}|${w.entries.reduce((n, e) => n + e.sets.length, 0)}`);
  if (differentPaths(listed.sort(), history.sort()).length) bad.push('consulta do histórico');

  const stored = photos.size ? await call<CopiedPhoto[]>('photos') : [];
  if (stored.length !== photos.size) bad.push('fotos: quantidade');
  const wrong = stored.filter(p => differentPaths(p, photos.get(p.id)).length).length;
  if (wrong) bad.push(`fotos: ${wrong} diferentes`);

  // o backup feito da cópia restaura num app vazio e dá o mesmo que o backup da origem
  const [a, b] = [await restored(from.data, now), await restored(copy, now)];
  if (typeof b === 'string' && typeof a !== 'string') bad.push('backup feito da cópia');
  else if (typeof a === 'string') out.notes.push('o backup da própria origem não abre de volta');
  else if (typeof b !== 'string' && dataDifferences(a, b).length) bad.push('restauração do backup feito da cópia');
}

async function readAll(page: (cursor: string | null) => Promise<{ records: DataRecord[]; next: string | null }>): Promise<AppData | null> {
  const records: DataRecord[] = [];
  let cursor: string | null = null;
  do { const p = await page(cursor); records.push(...p.records); cursor = p.next; } while (cursor);
  return joinRecords(records);
}

/** Os dados depois de exportar e restaurar num app novo, ou o motivo de não dar. */
async function restored(data: AppData, now: Date): Promise<AppData | string> {
  const text = JSON.stringify(buildBackup(data, __APP_VERSION__, now)), problem = await backupFileProblem(text, data);
  if (problem) return problem;
  const read = await readBackup(text);
  return read.kind === 'ok' ? restoreBackup(emptyAppData(), read.data, now).data : read.kind;
}

/** Linhas para o relatório do app. */
export function rehearsalLines(r: Rehearsal): string[] {
  const mb = (n: number) => `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;
  return [
    `App ${__APP_VERSION__} para o banco versão ${r.schema ?? '?'}, geração ${r.generation?.slice(0, 8) ?? '?'}${r.resumed ? ', continuada de um ensaio interrompido' : ''}`,
    `${(r.ms / 1000).toFixed(1).replace('.', ',')} s, até ${mb(r.peakBytes)}; reaberto: ${r.reopened ? 'sim' : 'não'}; recomeços: ${r.restarts}; fotos: ${r.photos}`,
    `Lotes: ${Object.entries(r.parts).map(([c, n]) => `${c} ${n}`).join(', ') || 'nenhum'}`,
    ...r.differences.map(d => `DIFERENTE: ${d}`),
    ...r.notes.map(n => `Já era assim: ${n}`)
  ];
}
