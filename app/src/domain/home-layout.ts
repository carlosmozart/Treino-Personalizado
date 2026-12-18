// Y5: o Início com os cartões que a pessoa escolhe e na ordem dela (como o Progresso, X6). Os
// avisos (boas-vindas, backup, tour) ficam sempre no topo; o treino de hoje e os destaques da
// época mudam de lugar, mas não somem.
import { cardLayout, type CardLayout } from './card-layout';

export const HOME_CARDS = [
  { id: 'semana', label: 'Esta semana' },
  { id: 'hoje', label: 'Treino de hoje', fixed: true },
  { id: 'feitos', label: 'Feito hoje' },
  // relógio pelo Health Connect: só aparece com o relógio ligado (Perfil › Relógio)
  { id: 'relogio', label: 'Relógio: sono, passos e atividades' },
  { id: 'doses', label: 'Doses de hoje (Protocolo)' },
  // calendário do advento, retrospectiva do ano e sugestão de deload
  { id: 'epoca', label: 'Destaques da época', fixed: true },
  { id: 'plano', label: 'Plano de treino' },
  { id: 'resumos', label: 'Resumo da semana e do mês' },
  { id: 'progresso', label: 'Sequência, semana e treinos' },
  { id: 'series', label: 'Séries da semana' },
  { id: 'peso', label: 'Peso' },
  // Y29: só aparece com alguma medida registrada
  { id: 'medidas', label: 'Medidas' },
  { id: 'agua', label: 'Água' }
] as const;

export type HomeCardId = (typeof HOME_CARDS)[number]['id'];
export type HomeLayout = CardLayout<HomeCardId>;
export const homeLayout = cardLayout<HomeCardId>(HOME_CARDS);
