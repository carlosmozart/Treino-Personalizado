// M24: importar o histórico do Strong e do Hevy (o CSV que cada um exporta, uma linha por série).
// O leitor acha as colunas pelo nome, aceita vírgula ou ponto e vírgula e vários formatos de data;
// os nomes em inglês viram os da biblioteca (data/import-names.ts) e o resto fica como veio.
import { isCardioName, libraryEntries } from '../data/exercise-library';
import { IMPORT_NAMES, importKey } from '../data/import-names';
import type { ActionResult } from './actions';
import { toDateKey, type DateKey } from './dates';
import type { AppData, Workout, WorkoutEntry, WorkoutSet } from './model';
import { key, touch } from './sync';
import { normalizeExerciseName } from './text';

export type ImportApp = 'strong' | 'hevy';
export type WeightUnit = 'kg' | 'lb';
const LB = 0.45359237;

// ---------- CSV ----------

/** Lê um CSV (aspas, aspas dobradas, quebra de linha dentro de aspas); o separador é adivinhado pela primeira linha. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.slice(0, clean.search(/\r?\n|$/));
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!;
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

// ---------- datas e números ----------

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, abr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, ago: 8,
  sep: 9, set: 9, oct: 10, out: 10, nov: 11, dec: 12, dez: 12
};

/** A data só vale se existe: "31/02" e o mês 15 de uma data americana virariam outro dia, sem aviso. */
function real(y: number, month: number, day: number, h: number, min: number, s = 0): Date | null {
  const d = new Date(y, month - 1, day, h, min, s);
  return d.getFullYear() === y && d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

/** "2024-01-15 08:30:00", "2024-01-15T08:30", "15 Jan 2024, 08:30", "Jan 15, 2024 8:30 PM", "15/01/2024 08:30". */
export function parseWhen(text: string): Date | null {
  const s = text.trim();
  if (!s) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return real(+m[1]!, +m[2]!, +m[3]!, +(m[4] ?? 12), +(m[5] ?? 0), +(m[6] ?? 0));
  const time = (h?: string, min?: string, ap?: string) => {
    let hh = +(h ?? 12);
    if (ap) { const pm = /p/i.test(ap); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
    return [hh, +(min ?? 0)] as const;
  };
  m = /^(\d{1,2})\s+([a-zç]{3})[a-zç.]*\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2})\s*([ap]\.?m\.?)?)?/i.exec(s);
  if (m && MONTHS[m[2]!.toLowerCase()]) { const [h, mi] = time(m[4], m[5], m[6]); return real(+m[3]!, MONTHS[m[2]!.toLowerCase()]!, +m[1]!, h, mi); }
  m = /^([a-z]{3})[a-z.]*\s+(\d{1,2}),?\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2})\s*([ap]\.?m\.?)?)?/i.exec(s);
  if (m && MONTHS[m[1]!.toLowerCase()]) { const [h, mi] = time(m[4], m[5], m[6]); return real(+m[3]!, MONTHS[m[1]!.toLowerCase()]!, +m[2]!, h, mi); }
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s);
  if (m) return real(+m[3]!, +m[2]!, +m[1]!, +(m[4] ?? 12), +(m[5] ?? 0));
  return null;
}

/** "1h 5m", "45m", "50 min", "3900" (segundos) → minutos. */
export function parseDuration(text: string): number | null {
  const s = text.trim().toLowerCase();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s) / 60);
  const h = /(\d+)\s*h/.exec(s), m = /(\d+)\s*m/.exec(s), sec = /(\d+)\s*s/.exec(s);
  if (!h && !m && !sec) return null;
  return Math.round((h ? +h[1]! * 60 : 0) + (m ? +m[1]! : 0) + (sec ? +sec[1]! / 60 : 0));
}

const num = (text: string | undefined) => {
  const v = Number((text ?? '').trim().replace(',', '.'));
  return Number.isFinite(v) ? v : 0;
};
const round = (n: number, step = 0.25) => Math.round(n / step) * step;

// ---------- nomes ----------

const LIBRARY = new Map(libraryEntries().map(e => [normalizeExerciseName(e.name), e.name]));

/** O nome da biblioteca para o nome do outro app; sem par, fica o nome como veio. */
export function libraryName(name: string): { name: string; matched: boolean } {
  const clean = name.trim();
  const fromEnglish = IMPORT_NAMES.get(importKey(clean));
  if (fromEnglish) return { name: fromEnglish, matched: true };
  const same = LIBRARY.get(normalizeExerciseName(clean));
  return same ? { name: same, matched: true } : { name: clean, matched: false };
}

// ---------- leitura dos arquivos ----------

export interface ImportPreview {
  app: ImportApp;
  workouts: Workout[];
  /** Cada nome do arquivo, o que virou e em quantos treinos aparece. */
  names: { source: string; name: string; matched: boolean; count: number }[];
  /** Linhas sem data ou sem exercício. */
  skipped: number;
}

const col = (header: string[], ...names: string[]) => {
  const h = header.map(x => x.trim().toLowerCase());
  for (const n of names) { const i = h.indexOf(n); if (i >= 0) return i; }
  return -1;
};

interface Row { when: Date; title: string; end?: Date; durationMin?: number; exercise: string; kind: 'work' | 'warmup'; technique?: 'drop'; failure?: boolean; weight: number; reps: number; km: number; seconds: number; rpe?: number }

/** Reconhece o app pelo cabeçalho e lê as séries. `unit`: as cargas do Strong (o arquivo não diz). */
export function readImportFile(text: string, unit: WeightUnit = 'kg'): ImportPreview | null {
  const rows = parseCsv(text);
  const header = rows[0];
  if (!header) return null;
  const strong = col(header, 'exercise name') >= 0 && col(header, 'set order') >= 0;
  const hevy = col(header, 'exercise_title') >= 0 && col(header, 'start_time') >= 0;
  if (!strong && !hevy) return null;
  const app: ImportApp = hevy ? 'hevy' : 'strong';
  const data: Row[] = [];
  let skipped = 0;

  if (app === 'strong') {
    const c = { date: col(header, 'date'), title: col(header, 'workout name'), dur: col(header, 'duration'), ex: col(header, 'exercise name'), order: col(header, 'set order'),
      w: col(header, 'weight'), reps: col(header, 'reps'), dist: col(header, 'distance'), sec: col(header, 'seconds'), rpe: col(header, 'rpe') };
    for (const r of rows.slice(1)) {
      const when = parseWhen(r[c.date] ?? '');
      const exercise = (r[c.ex] ?? '').trim();
      const order = (r[c.order] ?? '').trim().toUpperCase();
      // linhas de "Rest Timer" e afins não são séries
      if (!when || !exercise || /rest/i.test(order)) { skipped++; continue; }
      const w = num(r[c.w]);
      data.push({
        when, title: (r[c.title] ?? '').trim(), durationMin: parseDuration(r[c.dur] ?? '') ?? undefined, exercise,
        kind: order === 'W' ? 'warmup' : 'work', ...(order === 'D' ? { technique: 'drop' as const } : {}), failure: order === 'F',
        weight: round(unit === 'lb' ? w * LB : w), reps: Math.round(num(r[c.reps])), km: num(r[c.dist]), seconds: num(r[c.sec]),
        ...(num(r[c.rpe]) >= 6 ? { rpe: num(r[c.rpe]) } : {})
      } as Row);
    }
  } else {
    const c = { start: col(header, 'start_time'), end: col(header, 'end_time'), title: col(header, 'title'), ex: col(header, 'exercise_title'), type: col(header, 'set_type'),
      kg: col(header, 'weight_kg', 'weight'), lbs: col(header, 'weight_lbs'), reps: col(header, 'reps'), km: col(header, 'distance_km', 'distance'), mi: col(header, 'distance_miles'),
      sec: col(header, 'duration_seconds', 'duration'), rpe: col(header, 'rpe') };
    for (const r of rows.slice(1)) {
      const when = parseWhen(r[c.start] ?? '');
      const exercise = (r[c.ex] ?? '').trim();
      if (!when || !exercise) { skipped++; continue; }
      const type = (r[c.type] ?? '').trim().toLowerCase();
      const kg = c.kg >= 0 ? num(r[c.kg]) : num(r[c.lbs]) * LB;
      const end = parseWhen(r[c.end] ?? '') ?? undefined;
      data.push({
        when, end, title: (r[c.title] ?? '').trim(), exercise,
        kind: type === 'warmup' ? 'warmup' : 'work', ...(type === 'dropset' ? { technique: 'drop' as const } : {}), failure: type === 'failure',
        weight: round(kg), reps: Math.round(num(r[c.reps])), km: c.km >= 0 ? num(r[c.km]) : num(r[c.mi]) * 1.609344, seconds: num(r[c.sec]),
        ...(num(r[c.rpe]) >= 6 ? { rpe: num(r[c.rpe]) } : {})
      } as Row);
    }
  }

  // um treino por início (data e hora) e nome
  const groups = new Map<string, Row[]>();
  for (const r of data) {
    const k = `${r.when.getTime()}|${r.title}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const names = new Map<string, { source: string; name: string; matched: boolean; count: number }>();
  const workouts: Workout[] = [];
  const ids = new Set<string>();
  for (const rowsOf of groups.values()) {
    const first = rowsOf[0]!;
    const entries: WorkoutEntry[] = [];
    const byName = new Map<string, Row[]>();
    for (const r of rowsOf) byName.set(r.exercise, [...(byName.get(r.exercise) ?? []), r]);
    for (const [source, sets] of byName) {
      const lib = libraryName(source);
      const seen = names.get(source);
      names.set(source, { source, name: lib.name, matched: lib.matched, count: (seen?.count ?? 0) + 1 });
      // cardio: o da biblioteca ou o que tem distância; só tempo (prancha) é exercício por tempo
      const cardio = isCardioName(lib.name) || sets.every(s => !s.weight && !s.reps && s.km > 0);
      if (cardio) {
        const minutes = Math.max(1, Math.round(sets.reduce((t, s) => t + s.seconds, 0) / 60));
        const km = Math.round(sets.reduce((t, s) => t + s.km, 0) * 100) / 100;
        entries.push({ key: normalizeExerciseName(lib.name), name: lib.name, mode: 'cardio', sets: [], cardio: { minutes, ...(km ? { km } : {}) } });
        continue;
      }
      const timed = sets.every(s => !s.reps && s.seconds > 0);
      const out: WorkoutSet[] = sets.map(s => ({
        reps: timed ? Math.round(s.seconds) : s.reps, weight: s.weight, kind: s.kind,
        ...(s.technique ? { technique: s.technique } : {}), ...(s.failure ? { failure: true as const } : {}), ...(s.rpe ? { rpe: s.rpe } : {})
      }));
      entries.push({ key: normalizeExerciseName(lib.name), name: lib.name, mode: timed ? 'time' : 'reps', sets: out });
    }
    const date: DateKey = toDateKey(first.when);
    const durationMin = first.durationMin ?? (first.end ? Math.max(1, Math.round((first.end.getTime() - first.when.getTime()) / 60_000)) : undefined);
    const startedAt = first.when.toISOString();
    // o id é o mesmo a cada importação, para não duplicar; dois treinos no mesmo minuto não podem repeti-lo
    const base = `imp-${app}-${startedAt.slice(0, 16).replace(/[:T]/g, '-')}-${normalizeExerciseName(first.title || 'treino').replace(/\s+/g, '-').slice(0, 24)}`;
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    ids.add(id);
    workouts.push({
      id, date, startedAt, ...(durationMin ? { durationMin, endedAt: new Date(first.when.getTime() + durationMin * 60_000).toISOString() } : {}),
      ...(first.title ? { dayName: first.title } : {}), source: 'import', importedFrom: app, entries
    });
  }
  workouts.sort((a, b) => (a.startedAt ?? a.date).localeCompare(b.startedAt ?? b.date));
  return { app, workouts, names: [...names.values()].sort((a, b) => Number(a.matched) - Number(b.matched) || b.count - a.count), skipped };
}

/** Junta os treinos importados ao histórico; o que já estava (mesmo id) fica como está. */
export function importWorkouts(data: AppData, workouts: readonly Workout[], now: Date): ActionResult & { added: number } {
  const have = new Set(data.workouts.map(w => w.id));
  const fresh = workouts.filter(w => !have.has(w.id));
  if (!fresh.length) return { data, events: [], added: 0 };
  const draft = structuredClone(data);
  draft.workouts.push(...structuredClone(fresh));
  draft.workouts.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.startedAt ?? '').localeCompare(b.startedAt ?? '')));
  for (const w of fresh) touch(draft, key.workout(w.id), now);
  return { data: draft, events: [], added: fresh.length };
}
