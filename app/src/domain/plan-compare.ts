// KT15.4: montar e editar planos como um roteiro de ações, com o resultado em texto. O contrato
// (tests/contratos/treino/planos.json) e o relatório do celular comparam estes textos com os do PlanScript.kt.
import { addPlan } from './actions';
import type { ActionResult } from './actions';
import { DAY_KEYS, type DayKey } from './ai-plan';
import { toDateKey } from './dates';
import type { AppData, Plan, PlanDay, PlanExercise } from './model';
import { applyPlanChanges, describeChange, planChanges, type PlanChange } from './plan-diff';
import * as edit from './plan-edit';
import { mergePlan } from './plan-merge';
import { swapInPlan } from './plan-swap';
import { dedupeForRotation, disableRotation, enableRotation } from './rotation';
import { toggleSupersetWithNext } from './session-finish';
import { uses531 } from './wendler';

/** Campos do exercício; nulo apaga. */
type Patch = { [K in keyof Omit<PlanExercise, 'id' | 'name' | 'mode' | 'alternatives' | 'superset'>]?: PlanExercise[K] | null };
type DayPatch = { name?: string; focus?: string; optional?: boolean; note?: string; second?: DayKey | null };

/** Vale para o plano aberto: o do pedido, o de `abrir` ou o último criado. */
export type PlanAction =
  | readonly ['em', string] | readonly ['abrir', string]
  | readonly ['do zero', string, DayKey[], boolean] | readonly ['copiar'] | readonly ['apagar', string] | readonly ['de treino', string] | readonly ['juntar', string]
  | readonly ['dia', DayKey, DayPatch] | readonly ['limpar', DayKey] | readonly ['treino no dia', string, DayKey]
  | readonly ['por', DayKey, string, (number | null)?, (number | null)?] | readonly ['duplicar' | 'tirar', DayKey, string] | readonly ['devolver', DayKey, number, DayKey, string]
  | readonly ['mover', DayKey, string, 1 | -1] | readonly ['mudar', DayKey, string, Patch] | readonly ['descanso', DayKey, string, number | null] | readonly ['trocar' | 'reserva', DayKey, string, string]
  | readonly ['tirar reserva', DayKey, string, number] | readonly ['superset', DayKey, number]
  | readonly ['ligar rotação' | 'desligar rotação' | 'sem repetidos'] | readonly ['conferir' | 'novos', string]
  /** As mudanças do treino que vão para o plano: os tipos escolhidos, ou todos. */
  | readonly ['levar', string, PlanChange['kind'][]?];
export interface PlanAsk { now: number; plan: string | null; actions: PlanAction[] }

export const PLAN_PARTS = ['passos', 'planos'] as const;
export type PlanAnswer = Record<(typeof PLAN_PARTS)[number], string[]>;

const line = (...parts: (string | false | null | undefined | 0)[]) => parts.filter(Boolean).join(' | ');

function exerciseText(e: PlanExercise): string {
  const f = e.toFailure;
  return line(
    `${e.id} ${e.name}`, e.mode, `${e.sets}x${e.reps}`, (e.repMin || e.repMax) && `faixa ${e.repMin || '-'} a ${e.repMax || '-'}`, `${e.weight} kg`, !!e.seconds && `${e.seconds} s`, !!(e.minutes || e.km) && `${e.minutes} min ${e.km} km`,
    e.restSeconds !== undefined && `descanso ${e.restSeconds}`, !!e.increment && `sobe ${e.increment}`, e.perSide && 'por lado', !!e.sideRestSeconds && `entre lados ${e.sideRestSeconds}`, e.superset && `superset ${e.superset}`, !!e.supersetRest && `pausa ${e.supersetRest}`,
    e.optional && 'opcional', e.lockWeight && 'travada', e.finisher && `${e.finisher.technique} ${e.finisher.sets}`, f && `falha ${f === true ? 'última' : f === 'all' ? 'todas' : f.join('+')}`, e.backoff && `backoff ${e.backoff.percent} ${e.backoff.reps || '-'}`,
    !!e.repHold && `segurar ${e.repHold}`, !!e.warmupSets && `aquecer ${e.warmupSets}`, !!e.stack?.length && `pilha ${e.stack.join('+')}`, uses531(e) && `5/3/1 ${e.tm || '-'} ${e.tmSince ?? '-'}`, e.tip && `dica ${e.tip}`,
    !!e.alternatives.length && `reservas ${e.alternatives.map(a => `${a.name} (${a.mode})`).join(', ')}`
  );
}

function planText(p: Plan, active: boolean): string[] {
  const r = p.rotation;
  return [
    line(`${p.id} ${p.name}`, active && 'ativo', p.description, p.trainingTime, `criado ${p.createdAt} mudado ${p.updatedAt}`, p.progression === 'linear' && 'linear', r && `volta ${r.order.join('+') || '-'} meta ${r.perWeek} desde ${r.restartAt ?? '-'} lugar ${r.startIndex ?? 0}`),
    ...DAY_KEYS.flatMap(k => {
      const d = p.days[k], head = line(d.name, d.focus, d.optional && 'opcional', d.note && `nota ${d.note}`, d.second && `depois ${d.second}`);
      return head || d.exercises.length ? [`${k} ${head || '-'}`, ...d.exercises.map(exerciseText)] : [];
    })
  ];
}

const undef = <T extends object>(patch: T) => Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? undefined]));

export function runPlans(full: AppData, ask: PlanAsk): PlanAnswer {
  let data = full, now = new Date(ask.now), open = ask.plan ?? '', made = 0;
  const makeId = () => `n${++made}`, passos: string[] = [];
  ask.actions.forEach(([what, ...args], step) => {
    const text = (i: number) => args[i] as string, day = args[0] as DayKey, n = (i: number) => args[i] as number, workout = () => full.workouts.find(w => w.id === args[0])!;
    const details: string[] = [];
    const change = (fn: (p: Plan) => Plan) => edit.editPlan(data, open, fn, now);
    const create = (plan: Plan, activate = true): ActionResult => {
      const out = addPlan(data, plan, now, activate);
      open = Object.keys(out.data.plans).find(id => !data.plans[id])!;
      return out;
    };
    const act = (): ActionResult => {
      switch (what) {
        case 'em': now = new Date(text(0)); return { data, events: [] };
        case 'abrir': open = text(0); return { data, events: [] };
        case 'do zero': return create(edit.scratchPlan('novo', toDateKey(now), { name: text(0), days: args[1] as DayKey[], rotation: args[2] as boolean }));
        case 'copiar': return data.plans[open] ? create(edit.duplicatePlan(data.plans[open]!, 'copia', toDateKey(now), makeId), false) : { data, events: [] };
        case 'apagar': return edit.deletePlan(data, text(0), now);
        case 'de treino': return create(edit.planFromWorkout(workout(), 'treino', toDateKey(now), makeId));
        case 'juntar': return change(p => {
          const from = data.plans[text(0)];
          if (!from) return p;
          const { plan, report } = mergePlan(p, from);
          details.push(...report.map(r => `${r.day}${r.filled ? ' cheio' : ''} +${r.added} -${r.skipped}`));
          return plan;
        });
        case 'dia': return change(p => edit.updateDay(p, day, undef(args[1] as DayPatch) as Partial<PlanDay>));
        case 'limpar': return change(p => edit.clearDay(p, day));
        case 'treino no dia': return change(p => ({ ...p, days: { ...p.days, [args[1] as DayKey]: edit.workoutToPlanDay(workout(), makeId) } }));
        case 'por': return change(p => edit.addExercise(p, day, edit.newPlanExercise(text(1), makeId(), { sets: n(2) ?? undefined, reps: n(3) ?? undefined })));
        case 'duplicar': return change(p => edit.duplicateExercise(p, day, text(1), makeId()));
        case 'tirar': return change(p => edit.removeExercise(p, day, text(1)));
        case 'devolver': return change(p => {
          const ex = full.plans[ask.plan ?? '']?.days[args[2] as DayKey].exercises.find(e => e.id === args[3]);
          return ex ? edit.insertExercise(p, day, n(1), ex) : p;
        });
        case 'mover': return change(p => edit.moveExercise(p, day, text(1), args[2] as 1 | -1));
        case 'mudar': return change(p => edit.updateExercise(p, day, text(1), undef(args[2] as Patch)));
        case 'descanso': return change(p => edit.setPlanExerciseRest(p, day, text(1), n(2) ?? undefined));
        case 'trocar': return change(p => swapInPlan(p, day, text(1), text(2), data));
        case 'reserva': return change(p => edit.addAlternative(p, day, text(1), text(2)));
        case 'tirar reserva': return change(p => edit.removeAlternative(p, day, text(1), n(2)));
        case 'superset': return change(p => ({ ...p, days: { ...p.days, [day]: { ...p.days[day], exercises: toggleSupersetWithNext(p.days[day].exercises, n(1), () => `junto${step}`) } } }));
        case 'ligar rotação': return change(enableRotation);
        case 'desligar rotação': return change(disableRotation);
        case 'sem repetidos': return change(dedupeForRotation);
        case 'conferir':
          details.push(...planChanges(data.plans[open], workout()).map(describeChange), ...edit.addedEntries(data.plans[open], workout()).map(e => `novo ${e.name}`));
          return { data, events: [] };
        case 'novos': return change(p => edit.addEntriesToPlan(p, workout(), edit.addedEntries(p, workout()).map(e => e.key), makeId));
        case 'levar': {
          const w = workout(), kinds = args[1] as PlanChange['kind'][] | undefined;
          return w.dayKey ? change(p => applyPlanChanges(p, w.dayKey!, planChanges(p, w).filter(c => !kinds || kinds.includes(c.kind)), data)) : { data, events: [] };
        }
        default: throw new Error(`ação "${what as string}"`);
      }
    };
    const { data: next } = act();
    if (what !== 'em' && what !== 'abrir') passos.push([`${what}: ${next !== data ? 'feito' : 'nada'}`, ...details].join('; '));
    data = next;
  });
  return { passos, planos: Object.keys(data.plans).sort().flatMap(id => planText(data.plans[id]!, id === data.activePlanId)) };
}

const REPLAYS = 12;

/** O que o relatório refaz: mexer em cada dia do plano ativo, e o que os últimos treinos levariam para o plano. */
export function usualPlans(data: AppData, now: Date): PlanAsk[] {
  const base = now.getTime(), plan = data.activePlanId ? data.plans[data.activePlanId] : undefined, recent = data.workouts.slice(-REPLAYS);
  const days = plan ? DAY_KEYS.filter(k => plan.days[k].exercises.length) : [];
  const edits = days.flatMap((k): PlanAction[] => {
    const list = plan!.days[k].exercises, first = list[0]!, last = list.at(-1)!;
    return [
      ['duplicar', k, first.id], ['mover', k, first.id, 1], ['superset', k, 0], ['mudar', k, last.id, { sets: 4, weight: 42.5, lockWeight: true }], ['descanso', k, first.id, null], ['trocar', k, last.id, last.alternatives[0]?.name ?? 'Prancha'],
      ['reserva', k, first.id, 'Prancha'], ['tirar', k, first.id], ['devolver', k, 0, k, first.id]
    ];
  });
  return [
    { now: base, plan: plan?.id ?? null, actions: [...edits, ['sem repetidos'], ['ligar rotação'], ['desligar rotação'], ['copiar'], ...(days[0] ? [['limpar', days[0]] as const] : []), ...(plan ? [['juntar', plan.id] as const] : [])] },
    ...recent.flatMap((w): PlanAsk[] => (w.planId && data.plans[w.planId] ? [{ now: base, plan: w.planId, actions: [['conferir', w.id], ['novos', w.id], ['levar', w.id], ['conferir', w.id]] }] : [])),
    { now: base, plan: plan?.id ?? null, actions: recent.map(w => ['de treino', w.id] as const) }
  ];
}

/** Todos os nomes que os roteiros podem pôr num plano. */
export const askedNames = (asks: readonly PlanAsk[]): string[] => asks.flatMap(a => a.actions.flatMap(x => (x[0] === 'por' ? [x[2]] : x[0] === 'trocar' || x[0] === 'reserva' ? [x[3]] : [])));
