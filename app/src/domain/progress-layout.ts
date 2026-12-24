// X6: a aba Estatísticas do Progresso tem cartões demais para uma tela só. A pessoa escolhe quais
// aparecem e em que ordem; a escolha fica no aparelho (não entra no backup nem na junção).
import { cardLayout, type CardLayout } from './card-layout';

export const PROGRESS_CARDS = [
  // KT09: a evolução do movimento é o que se vem ver; os cartões da semana e do mês vêm depois
  { id: 'exercicio', label: 'Evolução por exercício' },
  { id: 'calor', label: 'Últimos 6 meses' },
  { id: 'volume', label: 'Volume semanal' },
  { id: 'desafios', label: 'Desafios do mês' },
  { id: 'series', label: 'Séries da semana' },
  { id: 'grupos', label: 'Séries por grupo' },
  { id: 'recuperacao', label: 'Recuperação por músculo' },
  { id: 'equilibrio', label: 'Equilíbrio entre exercícios' },
  // só aparece com o relógio ligado (Perfil › Relógio)
  { id: 'relogio', label: 'Sono e passos (relógio)' }
] as const;

export type ProgressCardId = (typeof PROGRESS_CARDS)[number]['id'];
export type ProgressLayout = CardLayout<ProgressCardId>;

export const progressLayout = cardLayout<ProgressCardId>(PROGRESS_CARDS);

export const DEFAULT_LAYOUT: ProgressLayout = progressLayout.DEFAULT;
export const parseLayout = progressLayout.parse;
export const serializeLayout = progressLayout.serialize;
/** Os cartões que aparecem, na ordem escolhida. */
export const visibleCards = progressLayout.visible;
/** Sobe (-1) ou desce (+1) um cartão na lista. */
export const moveCard = progressLayout.move;
/** Mostra ou esconde um cartão. */
export const setCardShown = progressLayout.setShown;
export const isDefaultLayout = progressLayout.isDefault;
export const cardLabel = progressLayout.label;
