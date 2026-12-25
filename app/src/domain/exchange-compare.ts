// KT15.5: arquivo de plano, plano da IA, Strong e Hevy, planilha e backup nos dois motores, só para comparar.
// O Kotlin responde em ExchangeScript.kt. Os arquivos vão como texto: ler o texto também está em prova.
import { isCardioName } from '../data/exercise-library';
import { IMPORT_NAMES, importKey } from '../data/import-names';
import { parseAiPlan } from './ai-plan';
import { aiPlanToPlan } from './ai-plan-import';
import { planBlock } from './ai-review';
import { buildBackup, readPlainBackup } from './backup';
import { restorePreview } from './backup-restore';
import { toDateKey, type DateKey } from './dates';
import { historyCsv } from './history-csv';
import { libraryName, parseCsv, readImportFile, type WeightUnit } from './import-apps';
import type { AppData, Plan, Workout } from './model';
import { exportPlan, readPlanFile } from './plan-share';
import { mergeAppData } from './sync';
import { normalizeExerciseName } from './text';
import { runTools, usualTools, type ToolsAsk } from './tools-compare';

export type ExchangeAsk =
  | { do: 'plano sai'; plan: string; loads: boolean; notes: boolean }
  | { do: 'plano entra'; text: string; today: DateKey }
  | { do: 'plano da ia'; text: string; name: string; today: DateKey; cardio: string[] }
  | { do: 'outro app'; text: string; unit: WeightUnit; english: Record<string, string>; library: Record<string, string>; cardio: string[] }
  | { do: 'planilha'; workouts: string }
  | { do: 'backup'; text: string; now: number }
  | { do: 'juntar'; local: string; file: string }
  | ToolsAsk;

const counter = () => { let n = 0; return (prefix: string) => `${prefix}-${++n}`; };

/** A resposta deste lado. O que não existe (`undefined`) some, como no JSON que volta do Android. */
export function runExchange(ask: ExchangeAsk): unknown {
  switch (ask.do) {
    case 'plano sai': return exportPlan(JSON.parse(ask.plan) as Plan, ask.loads, ask.notes);
    case 'plano entra': return readPlanFile(ask.text, ask.today, counter());
    case 'plano da ia': {
      const ai = parseAiPlan(ask.text), id = counter();
      if (!ai) return null;
      const made = aiPlanToPlan(ai, { id: 'p', name: ask.name, today: ask.today, makeId: () => id('ex'), isCardioName });
      return { warnings: ai.avisos, reasons: ai.dias.flatMap(d => d.exercicios.map(e => e.motivo ?? '')), plan: made.plan, notes: made.notes, exercises: made.exerciseCount, days: made.dayCount };
    }
    case 'outro app': return readImportFile(ask.text, ask.unit);
    case 'planilha': return historyCsv(JSON.parse(ask.workouts) as Workout[]);
    case 'backup': {
      const r = readPlainBackup(ask.text, new Date(ask.now));
      return r.kind !== 'ok' ? r : { kind: 'ok', data: r.data, exportedAt: r.exportedAt, appVersion: r.appVersion, ...(r.report ? { report: r.report } : {}) };
    }
    case 'juntar': {
      const local = JSON.parse(ask.local) as AppData, file = JSON.parse(ask.file) as AppData;
      return { data: mergeAppData(local, file), preview: restorePreview(local, file) };
    }
    default: return runTools(ask);
  }
}

/** O pedido de um CSV, com os nomes que o app conhece: a biblioteca ainda mora só na página. */
export function askImport(text: string, unit: WeightUnit = 'kg'): ExchangeAsk {
  const cells = [...new Set(parseCsv(text).flat().map(c => c.trim()))];
  const pairs = cells.map(c => [c, libraryName(c)] as const).filter(([, l]) => l.matched);
  const english = pairs.filter(([c]) => IMPORT_NAMES.has(importKey(c)));
  return {
    do: 'outro app', text, unit, english: Object.fromEntries(english.map(([c, l]) => [importKey(c), l.name])),
    library: Object.fromEntries(pairs.filter(([c]) => !IMPORT_NAMES.has(importKey(c))).map(([c, l]) => [normalizeExerciseName(c), l.name])),
    cardio: [...new Set([...cells, ...pairs.map(([, l]) => l.name)])].filter(isCardioName).map(normalizeExerciseName)
  };
}

export const askAi = (text: string, today: DateKey): ExchangeAsk =>
  ({ do: 'plano da ia', text, name: 'Plano da IA', today, cardio: [...new Set(text.split(/[|\n]/).map(t => t.trim()))].filter(isCardioName) });

/** Treinos como o Strong os exportaria, para ler de volta. */
function strongCsv(workouts: readonly Workout[]): string {
  const quote = (t: string) => `"${t.replace(/"/g, '""')}"`;
  return ['Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,RPE', ...workouts.flatMap(w => w.entries.flatMap(e => {
    const head = [`${w.date} 18:30:00`, quote(w.dayName ?? 'Treino'), `${Math.round(w.durationMin ?? 60)}m`, quote(e.name)];
    return e.mode === 'cardio' ? [[...head, 1, 0, 0, e.cardio?.km ?? 0, (e.cardio?.minutes ?? 0) * 60, ''].join(',')]
      : e.sets.map((s, i) => [...head, s.kind === 'warmup' ? 'W' : i + 1, s.weight, e.mode === 'time' ? 0 : s.reps, 0, e.mode === 'time' ? s.reps : 0, s.rpe ?? ''].join(','));
  }))].join('\n');
}

const RECENT = 12;

/** Com os dados de verdade: cada plano sai e volta, e um backup curto é lido e juntado. O que é pessoal fica na página. */
export function usualExchange(data: AppData, now: Date): ExchangeAsk[] {
  const today = toDateKey(now), plans = Object.values(data.plans), workouts = data.workouts.slice(-RECENT);
  const { protocols: _p, doses: _d, healthLog: _h, dayNotes: _n, measurements: _m, ...rest } = data;
  const short: AppData = { ...rest, workouts, profile: { ...data.profile, name: '' } };
  // as duas cópias: cada uma tem treinos que faltam na outra, e a do arquivo mudou o que tem em comum
  const later = new Date(now.getTime() + 60_000).toISOString();
  const local = { ...short, workouts: workouts.slice(2) };
  const common = workouts.slice(0, -2).map((w, i) => (i % 2 ? { ...w, durationMin: (w.durationMin ?? 0) + 1 } : w));
  const file = { ...short, workouts: common, sync: { ...short.sync, changed: { ...short.sync.changed, ...Object.fromEntries(common.map(w => [`workout:${w.id}`, later])) } } };
  return [
    ...plans.flatMap(plan => {
      const text = JSON.stringify(plan);
      return [[true, true], [false, false]].flatMap(([loads, notes]): ExchangeAsk[] => [
        { do: 'plano sai', plan: text, loads: loads!, notes: notes! }, { do: 'plano entra', text: JSON.stringify(exportPlan(plan, loads!, notes!)), today }
      ]);
    }),
    ...plans.map(plan => askAi(planBlock(plan).join('\n'), today)),
    { do: 'planilha', workouts: JSON.stringify(workouts) }, askImport(strongCsv(workouts)), askImport(strongCsv(workouts), 'lb'),
    { do: 'backup', text: JSON.stringify(buildBackup(short, 'comparar', now)), now: now.getTime() },
    { do: 'juntar', local: JSON.stringify(local), file: JSON.stringify(file) }, ...usualTools(data, now)
  ];
}

/** Cada valor da resposta numa linha ("plan.days.SEG.name: Peito"), para dizer onde está a diferença. */
export function flat(v: unknown, path = ''): Record<string, string> {
  if (!v || typeof v !== 'object') return { [path]: String(v) };
  const inside = Object.entries(v).filter(([, x]) => x !== undefined);
  return inside.length ? Object.assign({}, ...inside.map(([k, x]) => flat(x, path ? `${path}.${k}` : k))) as Record<string, string> : { [path]: Array.isArray(v) ? '[]' : '{}' };
}
