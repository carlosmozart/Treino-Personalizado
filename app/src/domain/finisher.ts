// Y12: técnica nas últimas séries do plano (drop-set ou rest-pause). O plano guarda quantas
// séries do fim são da técnica; o treino já abre com elas marcadas, e "Salvar no plano" (pelo
// treino ou a partir de um treino feito) leva a técnica junto.
import type { PlanExercise, SetKind, SetTechnique } from './model';
import { easier, fitLoad } from './load';
import { snapStack } from './stack';
import type { SessionSet } from './session-types';

export type Finisher = NonNullable<PlanExercise['finisher']>;
export const FINISHER_MAX = 3;

export const TECHNIQUE_LABEL: Record<SetTechnique, string> = { drop: 'drop-set', restpause: 'rest-pause' };

/** As séries do fim com a mesma técnica (a primeira de trabalho nunca conta). */
export function trailingTechnique(sets: readonly { kind: SetKind; technique?: SetTechnique | undefined }[]): Finisher | null {
  const work = sets.filter(s => s.kind === 'work');
  const t = work[work.length - 1]?.technique;
  if (!t) return null;
  let n = 0;
  for (let i = work.length - 1; i > 0 && work[i]!.technique === t; i--) n++;
  return n ? { technique: t, sets: Math.min(FINISHER_MAX, n) } : null;
}

/** Carga de cada drop: uns 20% mais leve que a anterior (no assistido, mais ajuda), de meio em meio quilo ou num pino que existe. */
const dropWeight = (name: string, w: number, stack?: readonly number[]) => {
  const target = easier(name, w, 0.2);
  return w > 0 && stack?.length ? fitLoad(name, w, target, 'menos', stack).weight : Math.max(0, Math.round(target * 2) / 2);
};

/**
 * Marca as últimas séries de trabalho com a técnica do plano. Drop-set: a carga vem da última vez
 * (mesma posição, num peso que existe) ou cai uns 20% a cada drop; rest-pause: a mesma carga, com menos repetições.
 */
export function applyFinisher(sets: SessionSet[], finisher: Finisher | undefined, last: readonly { weight: number; reps: number; technique?: SetTechnique | undefined }[] = [], name = '', stack?: readonly number[]): SessionSet[] {
  if (!finisher) return sets;
  const work = sets.map((s, i) => ({ s, i })).filter(x => x.s.kind === 'work');
  const n = Math.min(finisher.sets, work.length - 1);
  if (n < 1) return sets;
  const lastTech = last.filter(s => s.technique === finisher.technique);
  const out = [...sets];
  for (let k = 0; k < n; k++) {
    const { i } = work[work.length - n + k]!;
    const before = out[i - 1]!;
    const prev = lastTech[k];
    const weight = prev ? snapStack(prev.weight, stack, 'near') : (finisher.technique === 'drop' ? dropWeight(name, before.weight, stack) : before.weight);
    const reps = prev?.reps ?? (finisher.technique === 'restpause' ? Math.max(2, Math.round(before.reps * 0.4)) : before.reps);
    out[i] = { ...out[i]!, technique: finisher.technique, weight, reps };
  }
  return out;
}

/** "3 × 10 + 1 drop-set": as séries normais e as da técnica, para o resumo do Plano. */
export function finisherSummary(sets: number, finisher: Finisher | undefined): { straight: number; extra: string } {
  if (!finisher || finisher.sets >= sets) return { straight: sets, extra: '' };
  return { straight: sets - finisher.sets, extra: ` + ${finisher.sets} ${TECHNIQUE_LABEL[finisher.technique]}` };
}

/** Pelo treino: a técnica das séries de agora difere do plano? Volta o que gravar (ou null). */
export function finisherPatch(plan: Pick<PlanExercise, 'finisher' | 'sets'>, sets: readonly SessionSet[]): { finisher: Finisher | undefined } | null {
  const now = trailingTechnique(sets);
  const was = plan.finisher;
  if ((now?.technique ?? null) === (was?.technique ?? null) && (now?.sets ?? 0) === (was?.sets ?? 0)) return null;
  return { finisher: now ?? undefined };
}
