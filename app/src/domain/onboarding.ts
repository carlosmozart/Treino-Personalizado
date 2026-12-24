// Primeira abertura guiada: poucas perguntas escolhem os treinos (data/plan-templates.ts) e montam a
// semana com os dias pedidos (C3). Funções puras; a tela mostra e salva o mesmo plano.
import { buildWeek, type SetupBase } from '../data/plan-templates';
import type { Plan } from './model';
import { dedupeForRotation, enableRotation, setRotationPerWeek } from './rotation';

export type Goal = 'massa' | 'forca' | 'emagrecer' | 'saude';
export type Place = 'academia' | 'casa';
export type Level = 'iniciante' | 'intermediario' | 'avancado';
export type Schedule = 'fixo' | 'flexivel';

export interface SetupAnswers { goal: Goal; days: number; place: Place; level: Level; schedule: Schedule }

export interface SetupChoice {
  base: SetupBase;
  /** Treinos por semana: os da resposta. */
  days: number;
  /** Menos dias, para a pessoa escolher se quiser descansar entre os treinos. */
  fewer?: number;
  /** Dias "quando der": o plano já vem em rotação A/B/C. */
  rotation: boolean;
  /** Progressão linear (sobe ao completar as séries, no máximo uma vez por semana): iniciantes e o 5×5. */
  linear: boolean;
  /** Uma frase explicando a escolha. */
  why: string;
}

export function recommendPlan(a: SetupAnswers): SetupChoice {
  const days = Math.min(6, Math.max(2, Math.round(a.days)));
  const rotation = a.schedule === 'flexivel';
  const beginner = a.level === 'iniciante';
  const pick = (base: SetupBase, why: string, linear = beginner): SetupChoice => ({
    base, days, rotation, linear, why, ...(days > 3 && (beginner || a.place === 'casa') ? { fewer: 3 } : {})
  });

  if (a.place === 'casa') {
    return pick('em-casa', days > 3
      ? 'Peso do corpo, sem precisar de academia: pernas num dia, superior e abdômen no outro.'
      : 'Treino com o peso do corpo, sem precisar de academia; a progressão sobe as repetições.');
  }
  if (a.goal === 'forca' && a.level !== 'avancado' && days <= 3) {
    return pick('forca-5x5', 'Poucos exercícios básicos e pesados, com a carga subindo quando você completa as séries, no máximo uma vez por semana.', true);
  }
  if (days === 2 || (beginner && days === 3)) {
    return pick('corpo-inteiro', 'Dois treinos alternados que trabalham o corpo todo: cada músculo mais de uma vez por semana.');
  }
  if (days === 3) return pick('abc', 'Empurrar, puxar e pernas: cada grupo com um dia só dele.');
  if (days === 4) return pick('superior-inferior', 'Superior e inferior alternados: cada grupo duas vezes por semana.');
  if (days === 5) return pick('ppl-superior-inferior', 'Empurrar, puxar e pernas, mais um dia de superior e um de inferior: cada grupo duas vezes por semana.');
  return pick('ppl', 'Empurrar, puxar e pernas duas vezes por semana.');
}

/** O plano das respostas, igual na prévia e ao salvar: dias fixos, ou rotação com a meta pedida. */
export function buildSetup(a: SetupAnswers, today: string, id: string): Plan {
  const choice = recommendPlan(a);
  let plan = buildWeek(choice.base, choice.days, today, id);
  // a meta de treinos por semana é a que a pessoa respondeu, não o número de treinos da volta
  if (choice.rotation) plan = setRotationPerWeek(enableRotation(dedupeForRotation(plan)), choice.days);
  return choice.linear ? { ...plan, progression: 'linear' } : plan;
}
