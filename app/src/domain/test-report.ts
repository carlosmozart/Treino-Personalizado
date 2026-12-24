// Relatório de conferência: o que é preciso para achar um defeito sem pedir o backup. Junta a versão, a
// conferência dos dados, o que o app sugeriu ao lado do que foi feito, os próximos treinos, o diário e
// os erros. Nunca leva nome, peso, saúde, Protocolo, atividades, notas nem fotos.
import { DAY_KEYS, type DayKey } from './ai-plan';
import { appDataProblem } from './backup-validate';
import { fromDateKey, toDateKey, type DateKey } from './dates';
import { upcomingDays } from './exercise-outlook';
import type { AppData, Workout, WorkoutSet } from './model';
import { rotationState } from './rotation';
import { startSession } from './session-start';
import type { SessionExercise } from './session-types';
import { checklist, type Marks } from './test-checklist';
import { workSets } from './workouts';

export interface ReportInput {
  data: AppData;
  now: Date;
  /** Linhas da versão e do aparelho. */
  device: readonly string[];
  /** Conferências feitas fora daqui (o backup que abre, as cópias). */
  checks: readonly Check[];
  timings: readonly Timing[];
  events: readonly { at: string; text: string }[];
  errors: readonly { at: string; message: string; detail: string }[];
  /** O aparelho, pelo que o Android respondeu; vazio na web. */
  android?: readonly string[];
  /** O ensaio da cópia para o banco novo (KT12), só no APK de teste. */
  rehearsal?: readonly string[];
  /** A última troca de banco (KT13). */
  baseSwitch?: readonly string[];
  /** KT15: o motor em Kotlin comparado com este. Os detalhes citam exercícios e cargas: só vão com os treinos. */
  engine?: { lines: readonly string[]; details: readonly string[] };
  /** O que já aconteceu do roteiro de teste. */
  marks?: Marks;
  /** O que a pessoa quis contar. */
  note?: string;
  /** Leva os treinos e as sugestões? Sem eles ficam só contagens. */
  withTraining: boolean;
}

export interface Check { ok: boolean; text: string }
export interface Timing { name: string; p50: number; p95: number }

const RECENT = 6;
const n = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
const pad = (v: number) => String(v).padStart(2, '0');
/** Hora local, para bater com o que a pessoa lembra. */
const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${toDateKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const startOf = (w: Workout) => w.startedAt ?? `${w.date}T00:00:00`;

type AnySet = Pick<WorkoutSet, 'reps' | 'weight' | 'kind' | 'rpe' | 'failure' | 'technique' | 'backoff'>;
function setsText(sets: readonly AnySet[], mode: string): string {
  return sets.map(s => `${s.kind === 'warmup' ? 'aq ' : ''}${n(s.weight)}×${s.reps}${mode === 'time' ? 's' : ''}${s.rpe ? `@${n(s.rpe)}` : ''}${s.failure ? 'F' : ''}${s.technique ? ` ${s.technique}` : ''}${s.backoff ? ' backoff' : ''}`).join(' · ') || 'nenhuma';
}

function suggestedLine(ex: SessionExercise): string {
  if (ex.mode === 'cardio') return `${ex.cardio?.minutes ?? 0} min`;
  const p = ex.progression;
  return `${setsText(ex.sets, ex.mode)}${p ? ` [${p.kind}${p.pause ? `, pausa de ${p.pause.days} dias` : ''}] ${p.reason}` : ''}`.trim();
}

/** Os treinos anteriores a este: a sugestão daquele dia não pode ver o que veio depois. */
const historyBefore = (data: AppData, w: Workout): AppData =>
  ({ ...data, workouts: data.workouts.filter(o => o.id !== w.id && (o.date < w.date || (o.date === w.date && startOf(o) < startOf(w)))) });

export function dataChecks(data: AppData, now: Date): Check[] {
  const out: Check[] = [];
  const add = (bad: string | null, good: string) => out.push(bad ? { ok: false, text: bad } : { ok: true, text: good });
  const problem = appDataProblem(data);
  add(problem && `Dados com formato inesperado em: ${problem}`, 'Formato dos dados');
  const ids = new Set(data.workouts.map(w => w.id));
  const repeated = data.workouts.length - ids.size;
  add(repeated ? `${repeated} treinos com o mesmo id` : null, 'Nenhum treino repetido');
  const starts = data.workouts.filter(w => w.startedAt).map(w => w.startedAt!);
  const twins = starts.length - new Set(starts).size;
  add(twins ? `${twins} treinos com o mesmo horário de início` : null, 'Nenhum treino gravado duas vezes');
  const empty = data.workouts.filter(w => !w.entries.length).length;
  add(empty ? `${empty} treinos sem exercício` : null, 'Nenhum treino vazio');
  const today = toDateKey(now);
  const future = data.workouts.filter(w => w.date > today).length;
  add(future ? `${future} treinos com data no futuro` : null, 'Nenhum treino no futuro');
  const unsorted = data.workouts.filter((w, i) => i > 0 && data.workouts[i - 1]!.date > w.date).length;
  add(unsorted ? `${unsorted} treinos fora da ordem de data` : null, 'Histórico em ordem');
  add(data.activePlanId && !data.plans[data.activePlanId] ? 'O plano ativo não existe mais' : null, 'Plano ativo');

  // o que o app vai sugerir tem de existir no equipamento
  const plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  if (plan) {
    const off: string[] = [];
    for (const k of DAY_KEYS) for (const ex of startSession(data, plan.id, k, now, 'relatorio')?.exercises ?? []) {
      const bad = ex.mode === 'reps' && ex.sets.some(s => !(s.weight >= 0) || !(s.reps > 0) || (s.kind === 'work' && s.weight > 0 && !!ex.stack?.length && !ex.stack.includes(s.weight)));
      if (bad) off.push(ex.name);
    }
    add(off.length ? `Sugestão fora do equipamento: ${[...new Set(off)].join(', ')}` : null, 'Sugestões dentro do equipamento');
  }
  return out;
}

function recentWorkouts(data: AppData): string[] {
  const out: string[] = [];
  for (const w of data.workouts.slice(-RECENT).reverse()) {
    const marks = [w.source !== 'app' && w.source, w.deload && 'deload', w.light && `leve (${w.light})`, w.autoFinished && 'salvo sozinho', w.heart && 'com relógio'].filter(Boolean);
    out.push('', `${w.startedAt ? when(w.startedAt) : w.date} · ${w.dayName ?? 'Treino livre'} · ${w.durationMin ?? '?'} min${marks.length ? ` · ${marks.join(', ')}` : ''}`);
    const replay = w.planId && w.dayKey ? startSession(historyBefore(data, w), w.planId, w.dayKey, new Date(w.startedAt ?? `${w.date}T12:00:00`), 'relatorio') : null;
    for (const e of w.entries) {
      const was = replay?.exercises.find(x => !e.slotDay && (e.slot ? x.slotId === e.slot : x.key === e.key));
      out.push(`- ${e.name}${was && was.key !== e.key ? ` (no lugar de ${was.name})` : ''}`);
      out.push(`  feito:    ${e.mode === 'cardio' ? `${e.cardio?.minutes ?? 0} min${e.cardio?.km ? `, ${n(e.cardio.km)} km` : ''}` : setsText(e.sets, e.mode)}`);
      if (was && was.key === e.key) out.push(`  sugerido: ${suggestedLine(was)}`);
    }
    if (w.skipped?.length) out.push(`  não feitos: ${w.skipped.join(', ')}`);
  }
  return out;
}

function nextWorkouts(data: AppData, now: Date): string[] {
  const plan = data.activePlanId ? data.plans[data.activePlanId] : undefined;
  if (!plan) return ['Sem plano ativo.'];
  const out: string[] = [];
  const state = rotationState(plan, data.workouts, toDateKey(now));
  out.push(state ? `Rotação: ${state.slots.map((s, i) => (i === state.nextIndex ? `[${s}]` : s)).join(' ')} · ${plan.rotation!.perWeek} por semana` : 'Semana fixa');
  out.push(`Progressão ${plan.progression === 'linear' ? 'linear' : 'dupla'}`);
  // a rotação pode repetir um treino na volta: vale a primeira vez
  const days = new Map<DayKey, DateKey>();
  for (const { day, date } of upcomingDays(data, now)) if (!days.has(day)) days.set(day, date);
  for (const [k, date] of days) {
    const s = startSession(data, plan.id, k, fromDateKey(date), 'relatorio');
    if (!s) continue;
    out.push('', `${k} ${date.slice(8)}/${date.slice(5, 7)} · ${s.dayName}`);
    for (const ex of s.exercises) {
      const planned = plan.days[k].exercises.find(p => p.id === ex.slotId);
      const range = planned && ex.mode === 'reps' ? ` (plano: ${planned.sets}×${planned.repMin ?? planned.reps}${planned.repMax && planned.repMax !== planned.repMin ? `–${planned.repMax}` : ''})` : '';
      out.push(`- ${ex.name}${range}: ${suggestedLine(ex)}${planned?.lockWeight ? ' [carga travada]' : ''}${ex.stack ? ` {${ex.owned ?? 'pilha'} ${ex.stack.map(n).join('/')}}` : ''}`);
    }
  }
  return out;
}

/** Os ajustes que mudam sugestão e contas; os demais não interessam aqui. */
const SETTINGS = ['restSeconds', 'autoProgression', 'loadSource', 'effortScale', 'autoWarmup', 'volumeWarmup', 'volumeBodyweight', 'barWeight', 'dumbbells', 'exerciseSteps', 'weekStart', 'dailyForm', 'autoBackup', 'textScale', 'watch'] as const;

export function testReport(r: ReportInput): string {
  const { data } = r;
  const section = (title: string, lines: readonly string[]) => ['', `== ${title}`, ...lines];
  const checks = [...dataChecks(data, r.now), ...r.checks];
  const bad = checks.filter(c => !c.ok);
  const settings = data.settings as unknown as Record<string, unknown>;
  const steps = checklist(r.marks ?? {});
  const sets = data.workouts.reduce((t, w) => t + w.entries.reduce((m, e) => m + workSets(e).length, 0), 0);
  return [
    `Relatório do app · ${when(r.now.toISOString())}`,
    ...r.device,
    ...(r.note?.trim() ? section('O que a pessoa contou', [r.note.trim()]) : []),
    ...section(`Conferência: ${bad.length ? `${bad.length} ${bad.length === 1 ? 'ponto' : 'pontos'} para olhar` : 'tudo certo'}`, [...bad, ...checks.filter(c => c.ok)].map(c => `${c.ok ? '[ok]' : '[OLHAR]'} ${c.text}`)),
    ...(r.android?.length ? section('Aparelho', r.android) : []),
    ...(r.baseSwitch?.length ? section('Troca para o banco novo', r.baseSwitch) : []),
    ...(r.rehearsal?.length ? section('Ensaio da cópia para o banco novo', r.rehearsal) : []),
    ...(r.engine ? section('Motor novo, só comparado', [...r.engine.lines, ...(r.withTraining ? r.engine.details : [])]) : []),
    ...section(`Roteiro de teste: ${steps.filter(s => s.done).length} de ${steps.length}`, steps.map(s => `${s.done ? `[feito ${when(new Date(s.at!).toISOString())}]` : s.seen ? `[parte: ${s.seen} de ${s.of}]` : '[falta]'} ${s.label}`)),
    ...section('Tamanho', [
      `${data.workouts.length} treinos, ${sets} séries de trabalho, ${Object.keys(data.plans).length} planos`,
      ...(data.workouts.length ? [`de ${data.workouts[0]!.date} a ${data.workouts[data.workouts.length - 1]!.date}`] : [])
    ]),
    ...section('Velocidade dos cálculos (ms: metade das vezes até / quase sempre até)', r.timings.map(t => `${t.name}: ${n(t.p50)} / ${n(t.p95)}`)),
    ...section('Ajustes', SETTINGS.filter(k => settings[k] !== undefined).map(k => `${k}: ${JSON.stringify(settings[k])}`)),
    ...(r.withTraining ? [
      ...section(`Últimos ${Math.min(RECENT, data.workouts.length)} treinos (sugestão refeita com o plano e os ajustes de agora)`, recentWorkouts(data)),
      ...section('O que o app vai sugerir', nextWorkouts(data, r.now))
    ] : []),
    ...section('Diário do app', r.events.length ? r.events.map(e => `${when(e.at)} ${e.text}`) : ['vazio']),
    ...section(`Erros (${r.errors.length})`, r.errors.length ? r.errors.map(e => `${when(e.at)} ${e.message}\n${e.detail}`) : ['nenhum']),
    ''
  ].join('\n');
}

/** Metade e quase todas (95%) as medidas. */
export function percentiles(ms: readonly number[]): { p50: number; p95: number } {
  const s = [...ms].sort((a, b) => a - b);
  const at = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))] ?? 0;
  return { p50: at(0.5), p95: at(0.95) };
}
