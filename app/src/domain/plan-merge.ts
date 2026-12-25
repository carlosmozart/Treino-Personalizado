// M23: importar um plano juntando com o atual, em vez de virar outro plano. Os treinos do arquivo
// entram nos dias vazios; nos dias que já têm treino, os exercícios que faltam vão para o fim.
import { DAY_KEYS, type DayKey } from './ai-plan';
import { MAX_EXERCISES_PER_DAY, type Plan, type PlanDay, type PlanExercise } from './model';
import { MAX_ROTATION_SLOTS } from './rotation';
import { normalizeExerciseName } from './text';

export interface MergeDay {
  day: DayKey;
  /** O dia estava vazio e recebeu o treino inteiro do arquivo. */
  filled: boolean;
  added: number;
  /** Já estavam no dia (mesmo nome) ou passaram do limite de exercícios. */
  skipped: number;
}

/** Junta `incoming` (já lido e com ids novos) em `target`. Devolve o plano e o que mudou em cada dia. */
export function mergePlan(target: Plan, incoming: Plan): { plan: Plan; report: MergeDay[] } {
  const days = { ...target.days } as Record<DayKey, PlanDay>;
  const report: MergeDay[] = [];
  const filledKeys: DayKey[] = [];
  for (const k of DAY_KEYS) {
    const from = incoming.days[k];
    if (!from.exercises.length) continue;
    const day = days[k];
    // o segundo treino do dia (Y37) aponta para um dia do outro plano: não vale aqui
    const { second: _second, ...copy } = from;
    if (!day.exercises.length) {
      days[k] = { ...copy, exercises: from.exercises.map(e => ({ ...e })) };
      filledKeys.push(k);
      report.push({ day: k, filled: true, added: from.exercises.length, skipped: 0 });
      continue;
    }
    const have = new Set(day.exercises.map(e => normalizeExerciseName(e.name)));
    const ids = new Set(day.exercises.map(e => e.id));
    const added: PlanExercise[] = [];
    let skipped = 0;
    for (const e of from.exercises) {
      const key = normalizeExerciseName(e.name);
      if (have.has(key) || day.exercises.length + added.length >= MAX_EXERCISES_PER_DAY) { skipped++; continue; }
      have.add(key);
      let id = e.id;
      while (ids.has(id)) id = `${id}-i`;
      ids.add(id);
      // marca de superset própria, para não grudar num superset que já existe no dia
      added.push({ ...e, id, ...(e.superset ? { superset: `importado-${e.superset}` } : {}) });
    }
    if (added.length || skipped) report.push({ day: k, filled: false, added: added.length, skipped });
    if (added.length) days[k] = { ...day, exercises: [...day.exercises, ...added] };
  }
  // nada de novo: o plano não mudou, e a data dele também não
  if (!report.some(r => r.added)) return { plan: target, report };
  const plan: Plan = { ...target, days };
  // na rotação, os treinos que encheram dias vazios entram no fim da volta
  if (target.rotation && filledKeys.length) {
    const order = [...target.rotation.order, ...filledKeys].slice(0, MAX_ROTATION_SLOTS);
    plan.rotation = { ...target.rotation, order };
  }
  return { plan, report };
}
