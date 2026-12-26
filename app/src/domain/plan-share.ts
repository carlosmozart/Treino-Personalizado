// M23: compartilhar um plano por arquivo. Só as rotinas: nada de histórico, peso ou perfil.
// O arquivo vem de outra pessoa, então a leitura confere tudo e recria os ids.
import { MAX_STEP } from './load-step';
import { DAY_KEYS, type DayKey } from './ai-plan';
import type { DateKey } from './dates';
import { MAX_ROTATION_SLOTS, REST_SLOT, type RotationSlot } from './rotation';
import { MAX_EXERCISES_PER_DAY, type ExerciseMode, type Plan, type PlanDay, type PlanExercise } from './model';
import { FINISHER_MAX } from './finisher';
import { isAssisted } from './assisted';
import { uses531 } from './wendler';
import { BACKOFF_DEFAULT, BACKOFF_MAX, BACKOFF_MIN, normalizeFailure, REP_HOLD_MAX } from './set-schemes';

export const PLAN_FILE_KIND = 'treino-personalizado/plano';

/** Sobe só quando um leitor antigo entenderia errado o arquivo; campo novo que ele pode ignorar não conta. */
export const PLAN_FILE_VERSION = 1;
/** Um plano cheio tem uns 50 kB. */
export const MAX_PLAN_FILE_BYTES = 2 * 1024 * 1024;

/** `loads`: as cargas foram junto. Os arquivos até a 3.43 não dizem. */
export interface PlanFile { kind: typeof PLAN_FILE_KIND; version: typeof PLAN_FILE_VERSION; loads?: boolean; plan: Omit<Plan, 'id' | 'createdAt' | 'updatedAt'> }

/**
 * O que cada campo é, para o compartilhamento. O tipo exige todos: um campo novo no modelo não
 * compila até alguém dizer aqui se ele pode sair do aparelho.
 * - `rotina`: vai sempre;
 * - `carga`: só com "Incluir as cargas" (é de quem treina);
 * - `texto`: escrito à mão, pode ter algo pessoal; só com "Incluir as observações e dicas";
 * - `aparelho`: não sai (ids, datas, horário da pessoa).
 */
type Share = 'rotina' | 'carga' | 'texto' | 'aparelho';
const EXERCISE_FIELDS: Record<keyof PlanExercise, Share> = {
  id: 'aparelho', name: 'rotina', mode: 'rotina', sets: 'rotina', reps: 'rotina', repMin: 'rotina', repMax: 'rotina',
  increment: 'rotina', perSide: 'rotina', sideRestSeconds: 'rotina', weight: 'carga', seconds: 'rotina', minutes: 'rotina', km: 'rotina',
  restSeconds: 'rotina', superset: 'rotina', supersetRest: 'rotina', tip: 'texto', optional: 'rotina', alternatives: 'rotina',
  lockWeight: 'carga', finisher: 'rotina', wendler: 'rotina', tm: 'carga', tmSince: 'aparelho', toFailure: 'rotina', backoff: 'rotina',
  repHold: 'rotina', warmupSets: 'rotina', stack: 'rotina'
};
const DAY_FIELDS: Record<keyof PlanDay, Share> = { name: 'rotina', focus: 'rotina', optional: 'rotina', exercises: 'rotina', note: 'texto', second: 'rotina' };
const PLAN_FIELDS: Record<keyof Plan, Share> = {
  id: 'aparelho', name: 'rotina', description: 'texto', trainingTime: 'aparelho', createdAt: 'aparelho', updatedAt: 'aparelho',
  days: 'rotina', progression: 'rotina', rotation: 'rotina'
};

export interface ShareOptions { loads: boolean; notes: boolean }

function pick<T extends object>(v: T, fields: Record<keyof T, Share>, o: ShareOptions): Partial<T> {
  const goes = (s: Share) => s === 'rotina' || (s === 'carga' && o.loads) || (s === 'texto' && o.notes);
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && goes(fields[k as keyof T]))) as Partial<T>;
}

function sharedExercise(ex: PlanExercise): Partial<PlanExercise> {
  if (!isAssisted(ex.name)) return ex;
  const { tm: _tm, wendler: _method, tmSince: _since, ...rest } = ex;
  return rest;
}

/** O plano como pode sair do aparelho, no arquivo ou no PDF. Os ids e as datas ficam para a tela usar. */
export function planForSharing(plan: Plan, o: ShareOptions): Plan {
  const days = Object.fromEntries(DAY_KEYS.map(k => [k, {
    ...pick(plan.days[k], DAY_FIELDS, o),
    exercises: plan.days[k].exercises.map(e => ({
      weight: 0, ...pick(sharedExercise(e), EXERCISE_FIELDS, o), id: e.id, ...(uses531(e) ? { wendler: true } : {})
    }))
  }])) as unknown as Record<DayKey, PlanDay>;
  return {
    description: '', ...pick(plan, PLAN_FIELDS, o), days, id: plan.id, trainingTime: '', createdAt: plan.createdAt, updatedAt: plan.updatedAt,
    // o "recomeçar do A" é da história de quem manda
    ...(plan.rotation ? { rotation: { order: plan.rotation.order, perWeek: plan.rotation.perWeek } } : {})
  } as Plan;
}

/** Os textos livres do plano, para a pessoa ler antes de decidir se vão junto. */
export function sharedTexts(plan: Plan): string[] {
  return [plan.description, ...DAY_KEYS.flatMap(k => [plan.days[k].note, ...plan.days[k].exercises.map(e => e.tip?.trim() && `${e.name}: ${e.tip.trim()}`)])]
    .map(t => t?.trim() ?? '').filter(Boolean);
}

/** Arquivo do plano. Sem `withLoads`, nenhuma carga nem TM vai; sem `withNotes`, nenhum texto livre. */
export function exportPlan(plan: Plan, withLoads: boolean, withNotes = false): PlanFile {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = planForSharing(plan, { loads: withLoads, notes: withNotes });
  // ids ficam de fora: a importação cria outros
  const days = Object.fromEntries(DAY_KEYS.map(k => [k, { ...rest.days[k], exercises: rest.days[k].exercises.map(({ id: _e, ...e }) => e) }])) as unknown as Record<DayKey, PlanDay>;
  return { kind: PLAN_FILE_KIND, version: PLAN_FILE_VERSION, loads: withLoads, plan: { ...rest, days } };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const MODES: readonly ExerciseMode[] = ['reps', 'time', 'cardio'];

/** Y46: o nome do plano importado, com um número se você já tem um com esse nome ("ABC 3× (2)"). */
export function uniquePlanName(name: string, existing: readonly string[]): string {
  const taken = new Set(existing.map(n => n.trim().toLowerCase()));
  if (!taken.has(name.trim().toLowerCase())) return name;
  const base = name.replace(/\s*\(\d+\)\s*$/, '').trim();
  for (let n = 2; ; n++) if (!taken.has(`${base} (${n})`.toLowerCase())) return `${base} (${n})`;
}

/** T23: a pilha é da máquina de quem mandou: vem à parte e só entra se a pessoa confirmar. */
export interface ImportedStack { id: string; name: string; stack: number[] }
export interface PlanImport {
  plan: Plan;
  /** O que mudou ou pede atenção, para mostrar antes de importar. */
  notes: string[];
  stacks: ImportedStack[];
}

/** Põe no plano lido as pilhas que a pessoa confirmou. */
export function withStacks(plan: Plan, stacks: readonly ImportedStack[]): Plan {
  const byId = new Map(stacks.map(s => [s.id, s.stack]));
  const days = Object.fromEntries(DAY_KEYS.map(k => [k, {
    ...plan.days[k], exercises: plan.days[k].exercises.map(e => (byId.has(e.id) ? { ...e, stack: [...byId.get(e.id)!] } : e))
  }])) as Record<DayKey, PlanDay>;
  return { ...plan, days };
}

const names = (list: readonly string[]) => {
  const u = [...new Set(list)];
  return u.length > 3 ? `${u.slice(0, 3).join(', ')} e mais ${u.length - 3}` : u.join(', ');
};

/** Lê o arquivo e devolve um plano novo (ids novos), com o que foi adaptado, ou o motivo de recusa. */
export function readPlanFile(text: string, today: DateKey, makeId: (prefix: string) => string): PlanImport | { error: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { error: 'O arquivo não é um plano válido.' }; }
  if (!isObj(raw) || raw.kind !== PLAN_FILE_KIND || !isObj(raw.plan) || !isObj(raw.plan.days)) {
    return { error: 'Este arquivo não é um plano do Treino Personalizado. Para restaurar um backup, use Perfil → Dados e backup.' };
  }
  if (typeof raw.version === 'number' && raw.version > PLAN_FILE_VERSION) {
    return { error: 'Este plano foi salvo por uma versão mais nova do app. Atualize o app e importe de novo.' };
  }
  const p = raw.plan;
  const days = {} as Record<DayKey, PlanDay>;
  const stacks: ImportedStack[] = [];
  const fixed: string[] = [], needTm: string[] = [];
  let total = 0, over = 0, nameless = 0, loaded = false;
  // KT04: até a 3.43, o arquivo "sem cargas" zerava as cargas e deixava a TM de quem mandou. Sem
  // nenhuma carga no arquivo inteiro, a TM é dele, não da pessoa
  const anyWeight = DAY_KEYS.some(k => {
    const list = (p.days as Record<string, unknown>)[k];
    return isObj(list) && Array.isArray(list.exercises) && list.exercises.some(e => isObj(e) && typeof e.weight === 'number' && e.weight > 0);
  });
  const withLoads = typeof raw.loads === 'boolean' ? raw.loads : anyWeight;
  for (const k of DAY_KEYS) {
    const d = isObj((p.days as Record<string, unknown>)[k]) ? (p.days as Record<string, Record<string, unknown>>)[k]! : {};
    const all = Array.isArray(d.exercises) ? d.exercises.filter(isObj) : [];
    const named = all.filter(e => str(e.name, 80).trim());
    nameless += all.length - named.length;
    over += Math.max(0, named.length - MAX_EXERCISES_PER_DAY);
    const exercises: PlanExercise[] = named.slice(0, MAX_EXERCISES_PER_DAY).map(e => {
      const name = str(e.name, 80).trim();
      const num = (v: unknown, min: number, max: number, dflt: number) => {
        if (typeof v !== 'number' || !Number.isFinite(v)) return dflt;
        const n = Math.min(max, Math.max(min, v));
        if (n !== v) fixed.push(name);
        return n;
      };
      const mode = MODES.includes(e.mode as ExerciseMode) ? (e.mode as ExerciseMode) : 'reps';
      const ex: PlanExercise = {
        id: makeId('ex'), name, mode,
        sets: Math.round(num(e.sets, 1, 20, 3)), reps: Math.round(num(e.reps, 0, 100, 10)),
        weight: withLoads ? num(e.weight, 0, 999, 0) : 0, minutes: num(e.minutes, 0, 300, 0), km: num(e.km, 0, 200, 0),
        optional: e.optional === true,
        alternatives: Array.isArray(e.alternatives)
          ? e.alternatives.filter(isObj).map(a => ({ name: str(a.name, 80).trim(), mode: MODES.includes(a.mode as ExerciseMode) ? (a.mode as ExerciseMode) : 'reps' })).filter(a => a.name).slice(0, 5)
          : []
      };
      if (typeof e.seconds === 'number') ex.seconds = Math.round(num(e.seconds, 5, 600, 30));
      if (typeof e.restSeconds === 'number') ex.restSeconds = Math.round(num(e.restSeconds, 0, 600, 90));
      if (typeof e.repMin === 'number') ex.repMin = Math.round(num(e.repMin, 1, 100, ex.reps));
      if (typeof e.repMax === 'number') ex.repMax = Math.round(num(e.repMax, 1, 100, ex.reps));
      if (ex.repMin !== undefined && ex.repMax !== undefined && ex.repMin > ex.repMax) {
        [ex.repMin, ex.repMax] = [ex.repMax, ex.repMin];
        fixed.push(name);
      }
      // 0 = Auto: fica de fora
      if (typeof e.increment === 'number' && e.increment > 0) ex.increment = num(e.increment, 0.1, MAX_STEP, 2.5);
      if (typeof e.superset === 'string' && e.superset) ex.superset = str(e.superset, 40);
      if (ex.mode === 'reps') {
        // Y41: a última, todas ou as escolhidas
        if (e.toFailure === true || e.toFailure === 'all') ex.toFailure = e.toFailure;
        else if (Array.isArray(e.toFailure)) {
          const picked = normalizeFailure(e.toFailure.filter((n): n is number => typeof n === 'number').map(Math.round), ex.sets);
          if (picked) ex.toFailure = picked;
        }
        // Y40: back-off em porcentagem da principal
        if (isObj(e.backoff) && typeof e.backoff.percent === 'number' && ex.sets > 1) {
          ex.backoff = { percent: Math.round(num(e.backoff.percent, BACKOFF_MIN, BACKOFF_MAX, BACKOFF_DEFAULT)) };
          if (typeof e.backoff.reps === 'number') ex.backoff.reps = Math.round(num(e.backoff.reps, 1, 100, ex.reps));
        }
        // Y42: segurar cada repetição
        if (typeof e.repHold === 'number' && e.repHold >= 1) ex.repHold = Math.round(num(e.repHold, 1, REP_HOLD_MAX, 3));
        if (e.perSide === true) {
          ex.perSide = true;
          if (typeof e.sideRestSeconds === 'number' && e.sideRestSeconds > 0) ex.sideRestSeconds = Math.round(num(e.sideRestSeconds, 1, 300, 15));
        }
        if (typeof e.warmupSets === 'number' && e.warmupSets >= 1) ex.warmupSets = Math.round(num(e.warmupSets, 1, 5, 1));
        // Y12: drop-set ou rest-pause nas últimas séries; a primeira nunca é da técnica
        const f = e.finisher;
        if (isObj(f) && (f.technique === 'drop' || f.technique === 'restpause') && typeof f.sets === 'number' && f.sets >= 1 && ex.sets > 1) {
          ex.finisher = { technique: f.technique, sets: Math.round(num(f.sets, 1, Math.min(FINISHER_MAX, ex.sets - 1), 1)) };
        }
        // Y36: o método vem sempre; a TM, só com as cargas
        if (!isAssisted(name) && (e.wendler === true || (typeof e.tm === 'number' && e.tm > 0))) {
          ex.wendler = true;
          if (withLoads && typeof e.tm === 'number' && e.tm > 0) { ex.tm = num(e.tm, 1, 500, 0); ex.tmSince = today; } else needTm.push(name);
        }
      }
      if (withLoads && e.lockWeight === true && ex.mode !== 'cardio') ex.lockWeight = true;
      if (ex.mode !== 'cardio' && (ex.weight > 0 || ex.tm)) loaded = true;
      if (Array.isArray(e.stack) && ex.mode !== 'cardio') {
        const stack = [...new Set(e.stack.filter((w): w is number => typeof w === 'number' && w > 0 && w < 1000))].sort((a, b) => a - b).slice(0, 60);
        if (stack.length) stacks.push({ id: ex.id, name, stack });
      }
      if (ex.superset && typeof e.supersetRest === 'number' && e.supersetRest > 0) ex.supersetRest = Math.round(num(e.supersetRest, 5, 300, 30));
      const tip = str(e.tip, 300).trim();
      if (tip) ex.tip = tip;
      return ex;
    });
    total += exercises.length;
    const note = str(d.note, 1000).trim();
    const second = DAY_KEYS.find(x => x === d.second && x !== k);
    days[k] = { name: str(d.name, 80), focus: str(d.focus, 120), optional: d.optional === true, exercises, ...(note ? { note } : {}), ...(second ? { second } : {}) };
  }
  if (!total) return { error: 'O plano do arquivo não tem nenhum exercício.' };
  const plan: Plan = {
    id: makeId('plano'), name: str(p.name, 80).trim() || 'Plano compartilhado', description: str(p.description, 500),
    trainingTime: /^\d{1,2}:\d{2}$/.test(str(p.trainingTime, 5)) ? str(p.trainingTime, 5) : '', createdAt: today, updatedAt: today, days
  };
  if (p.progression === 'linear') plan.progression = 'linear';
  if (isObj(p.rotation) && Array.isArray(p.rotation.order)) {
    // T14: treinos podem se repetir e "rest" é um dia de descanso da volta
    const order = p.rotation.order.filter((k): k is RotationSlot => k === REST_SLOT || DAY_KEYS.includes(k as DayKey)).slice(0, MAX_ROTATION_SLOTS);
    if (order.length === MAX_ROTATION_SLOTS && order.every(k => k === REST_SLOT)) return { error: 'A rotação precisa incluir um treino.' };
    const perWeek = typeof p.rotation.perWeek === 'number' ? p.rotation.perWeek : NaN;
    plan.rotation = { order, perWeek: Number.isFinite(perWeek) ? Math.round(Math.min(7, Math.max(1, perWeek))) : Math.max(1, new Set(order.filter(k => k !== REST_SLOT)).size) };
  }
  const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const notes = [
    needTm.length ? `5/3/1 em ${names(needTm)}: o arquivo não traz a carga máxima de treino (TM). Diga a sua no Plano; até lá, o treino abre sem as cargas do ciclo.` : '',
    loaded ? 'O arquivo traz as cargas de quem mandou. Confira cada uma antes de treinar.' : '',
    over ? `${s(over, 'exercício ficou', 'exercícios ficaram')} de fora: passam do limite de ${MAX_EXERCISES_PER_DAY} por dia.` : '',
    nameless ? `${s(nameless, 'exercício sem nome ficou', 'exercícios sem nome ficaram')} de fora.` : '',
    fixed.length ? `Números fora do que o app aceita foram acertados em ${names(fixed)}.` : ''
  ].filter(Boolean);
  return { plan, notes, stacks };
}
