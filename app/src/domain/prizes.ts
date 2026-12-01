// Y17: presentes do calendário do advento que ficam para sempre. Aos sábados de dezembro (até o
// dia 24), a porta traz, além do conteúdo do dia, um presente; quem abre a porta ganha. Fica nas
// configurações (vai no backup), uma lista curta de ids conhecidos.
import { updateSettings, type ActionResult } from './actions';
import type { AppData, Settings } from './model';

export const PRIZES = ['cor-dourada', 'gorro-natal', 'enfeite-sequencia'] as const;
export type PrizeId = (typeof PRIZES)[number];

export const PRIZE_INFO: Record<PrizeId, { title: string; text: string }> = {
  'cor-dourada': {
    title: 'A cor de destaque Dourado',
    text: 'Uma cor nova para os botões, só para quem abriu esta porta. Ela fica em Perfil › Aparência › Cor de destaque, e é sua para sempre.'
  },
  'gorro-natal': {
    title: 'O gorro de Natal do personagem',
    text: 'Seu personagem do modo RPG ganha um gorro de Natal. Ligue ou desligue em Perfil › personagem › Mudar aparência, quando quiser, o ano todo.'
  },
  'enfeite-sequencia': {
    title: 'Um gorro na sua sequência',
    text: 'A sequência de treinos no Início ganha um gorrinho de Natal. Dá para tirar em Perfil › Aparência.'
  }
};

/** Os presentes guardados, só os conhecidos, cada um uma vez, na ordem de PRIZES. */
export function prizesOf(settings: Pick<Settings, 'prizes'> | undefined): PrizeId[] {
  const have = new Set(Array.isArray(settings?.prizes) ? settings.prizes : []);
  return PRIZES.filter(id => have.has(id));
}

export const hasPrize = (settings: Pick<Settings, 'prizes'> | undefined, id: PrizeId) => prizesOf(settings).includes(id);

/** Dá o presente (já tinha: nada muda). */
export function grantPrize(data: AppData, id: PrizeId, now: Date): ActionResult {
  if (hasPrize(data.settings, id)) return { data, events: [] };
  return updateSettings(data, { prizes: [...prizesOf(data.settings), id] }, now);
}

/** As portas de presente do ano: os sábados de 1º a 24 de dezembro, um presente em cada, na ordem. */
export function prizeDoors(year: number): Map<number, PrizeId> {
  const doors = new Map<number, PrizeId>();
  for (let day = 1; day <= 24 && doors.size < PRIZES.length; day++) {
    if (new Date(year, 11, day).getDay() === 6) doors.set(day, PRIZES[doors.size]!);
  }
  return doors;
}

/** A sequência mostra o gorrinho: tem o presente e não desligou. */
export const streakHatOn = (settings: Pick<Settings, 'prizes' | 'streakHat'> | undefined) =>
  hasPrize(settings, 'enfeite-sequencia') && settings?.streakHat !== false;
