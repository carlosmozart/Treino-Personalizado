// Y26: no fim do treino, o que saiu diferente do plano (trocas, séries, repetições, tempo, carga
// travada, exercício que ficou de fora), cada coisa com a sua marca para levar ao plano. Nada muda
// sem a pessoa marcar. Os acrescentados ficam com o "Novo neste treino" (T13).
import type { DayKey } from './ai-plan';
import type { AppData, Plan, PlanExercise, Workout, WorkoutEntry } from './model';
import { removeExercise, repsPatch, setsPatch, updateExercise } from './plan-edit';
import { swapInPlan } from './plan-swap';
import { uses531 } from './wendler';
import { normalizeExerciseName } from './text';

export type PlanChange =
  | { id: string; kind: 'swap'; slot: string; from: string; to: string }
  | { id: string; kind: 'sets'; slot: string; name: string; from: number; to: number }
  | { id: string; kind: 'reps'; slot: string; name: string; from: string; to: string; patch: Partial<PlanExercise> }
  | { id: string; kind: 'seconds'; slot: string; name: string; from: number; to: number }
  | { id: string; kind: 'weight'; slot: string; name: string; from: number; to: number }
  | { id: string; kind: 'dropped'; slot: string; name: string };

const kg = (n: number) => `${String(n).replace('.', ',')} kg`;
const repsText = (e: Pick<PlanExercise, 'reps' | 'repMin' | 'repMax'>) => (e.repMin && e.repMax && e.repMin !== e.repMax ? `${e.repMin}–${e.repMax}` : String(e.reps));

/** As séries de trabalho (as de drop-set e rest-pause contam, como no plano). */
const workSets = (e: WorkoutEntry) => e.sets.filter(s => s.kind === 'work');
/** O número que todas as séries de trabalho comuns repetiram; sem ser igual em todas, nada. */
function uniform(e: WorkoutEntry, pick: (s: WorkoutEntry['sets'][number]) => number): number | null {
  // a série "até a falha" do plano (Y34) e a "+" do 5/3/1 variam de propósito
  const plain = workSets(e).filter(s => !s.technique && !s.amrap && !s.backoff);
  if (!plain.length) return null;
  const v = pick(plain[0]!);
  return plain.every(s => pick(s) === v) ? v : null;
}

/** O dia do plano de onde o treino veio, se ainda existir. */
function dayOf(plan: Plan | undefined, w: Workout) {
  return plan && w.planId === plan.id && w.dayKey ? plan.days[w.dayKey] : undefined;
}

export function planChanges(plan: Plan | undefined, w: Workout): PlanChange[] {
  const day = dayOf(plan, w);
  if (!day) return [];
  const out: PlanChange[] = [];
  const done = new Set<string>();
  for (const e of w.entries) {
    // M48: exercício de um dia juntado fica com o plano dele (não entra nas diferenças deste dia)
    if (!e.slot || e.added || e.slotPlan || (e.slotDay && e.slotDay !== w.dayKey)) continue;
    const ex = day.exercises.find(x => x.id === e.slot);
    if (!ex) continue;
    done.add(ex.id);
    if (e.key !== normalizeExerciseName(ex.name)) {
      out.push({ id: `swap-${ex.id}`, kind: 'swap', slot: ex.id, from: ex.name, to: e.name });
      continue; // trocado: as séries de hoje são de outro exercício
    }
    // Y36: no 5/3/1 as séries mudam toda semana de propósito; no treino mais leve (W2) e na semana
    // de deload (M32), os números menores são do dia, não do plano
    if (e.mode === 'cardio' || ex.mode !== e.mode || uses531(ex) || w.light || w.deload) continue;
    const n = workSets(e).length;
    const sets = n ? setsPatch(ex, n) : null;
    if (sets) out.push({ id: `sets-${ex.id}`, kind: 'sets', slot: ex.id, name: ex.name, from: ex.sets, to: sets.sets });
    if (e.mode === 'reps') {
      const r = uniform(e, s => s.reps);
      const patch = r === null ? null : repsPatch(ex, r);
      if (patch) out.push({ id: `reps-${ex.id}`, kind: 'reps', slot: ex.id, name: ex.name, from: repsText(ex), to: repsText({ ...ex, ...patch }), patch });
      if (ex.lockWeight) {
        const wt = uniform(e, s => s.weight);
        if (wt !== null && wt !== ex.weight) out.push({ id: `weight-${ex.id}`, kind: 'weight', slot: ex.id, name: ex.name, from: ex.weight, to: wt });
      }
    } else if (e.mode === 'time') {
      const secs = uniform(e, s => s.reps);
      if (secs !== null && ex.seconds && secs !== ex.seconds) out.push({ id: `seconds-${ex.id}`, kind: 'seconds', slot: ex.id, name: ex.name, from: ex.seconds, to: secs });
    }
  }
  // o que não foi feito (os opcionais não contam): tirar do plano é uma escolha, nunca automática
  for (const ex of day.exercises) {
    if (!ex.optional && !done.has(ex.id)) out.push({ id: `dropped-${ex.id}`, kind: 'dropped', slot: ex.id, name: ex.name });
  }
  return out;
}

/** O texto de cada mudança no resumo. */
export function describeChange(c: PlanChange): string {
  switch (c.kind) {
    case 'swap': return `${c.from} → ${c.to}`;
    case 'sets': return `${c.name}: ${c.from} → ${c.to} séries`;
    case 'reps': return `${c.name}: ${c.from} → ${c.to} repetições`;
    case 'seconds': return `${c.name}: ${c.from} → ${c.to} s`;
    case 'weight': return `${c.name}: carga travada ${kg(c.from)} → ${kg(c.to)}`;
    case 'dropped': return `${c.name}: ficou de fora. Tirar do plano`;
  }
}

/** Leva ao dia do plano as mudanças escolhidas. Plano mudado no meio tempo: o que não acha, pula. */
export function applyPlanChanges(plan: Plan, dayKey: DayKey, changes: readonly PlanChange[], data: Pick<AppData, 'workouts'>): Plan {
  let p = plan;
  for (const c of changes) {
    const ex = p.days[dayKey]?.exercises.find(x => x.id === c.slot);
    if (!ex) continue;
    switch (c.kind) {
      case 'swap': if (normalizeExerciseName(ex.name) === normalizeExerciseName(c.from)) p = swapInPlan(p, dayKey, c.slot, c.to, data); break;
      case 'sets': p = updateExercise(p, dayKey, c.slot, { sets: c.to }); break;
      case 'reps': p = updateExercise(p, dayKey, c.slot, c.patch); break;
      case 'seconds': p = updateExercise(p, dayKey, c.slot, { seconds: c.to }); break;
      case 'weight': p = updateExercise(p, dayKey, c.slot, { weight: c.to }); break;
      case 'dropped': p = removeExercise(p, dayKey, c.slot); break;
    }
  }
  return p;
}
