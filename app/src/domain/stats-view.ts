// KT17: o que as Estatísticas mostram, já em texto. A página e a tela em Kotlin (Stats.kt) dizem o mesmo.
import { toDateKey, type DateKey } from './dates';
import { formatNumber, plural } from './format';
import { liftedText } from './history-view';
import { LIFT_NAME, liftBalance } from './lift-balance';
import { weekStartSetting, type AppData } from './model';
import { muscleRecovery, readyText, type RecoveryStatus } from './recovery';
import { heatmap, muscleBalance, statsSummary, untrainedGroups, weeklyVolume } from './stats';
import { weeklySets, type GroupWeek } from './weekly-sets';
import { volumeBasis, volumeOptions, workoutVolume } from './workouts';

export interface StatsBlock { label: string; value: string; hint: string }

export function statsBlocks(data: AppData, now: Date): StatsBlock[] {
  const s = statsSummary(data, now), w = s.weight30d, opts = volumeOptions(data);
  // T19: tudo o que já foi levantado
  const lifted = data.workouts.reduce((n, x) => n + workoutVolume(x, opts), 0);
  return [
    { label: 'Treinos', value: String(s.totalWorkouts), hint: '' },
    { label: 'Este mês', value: String(s.thisMonth), hint: 'dias treinados' },
    { label: 'Sequência', value: String(s.streak), hint: `recorde ${s.longestStreak}` },
    { label: 'Peso em 30 dias', value: w === null ? '—' : `${w > 0 ? '+' : ''}${formatNumber(w)} kg`, hint: '' },
    { label: 'Total levantado', value: liftedText(lifted), hint: lifted ? `em ${plural(s.totalWorkouts, 'treino', 'treinos')}, desde o primeiro` : 'some a carga × repetições de todas as séries' }
  ];
}

/** Cada semana em sete letras: a intensidade do dia (0 a 3) ou "-" se ainda não chegou. */
export function heatView(data: AppData, now: Date) {
  const grid = heatmap(data, now), text = plural(grid.flat().filter(c => c.level > 0).length, 'dia treinado', 'dias treinados');
  return { from: grid[0]![0]!.date, weeks: grid.map(w => w.map(c => (c.future ? '-' : c.level)).join('')), text, said: `Mapa de treinos: ${text} nos últimos 6 meses` };
}

const WEEK_SPAN = { seg: 'segunda a domingo', dom: 'domingo a sábado', sab: 'sábado a sexta' };

export function volumeView(data: AppData, now: Date) {
  const weeks = weeklyVolume(data, now, 8), current = weeks.at(-1)!.volume, previous = weeks.at(-2)!.volume;
  const change = previous ? Math.round(((current - previous) / previous) * 100) : null;
  const kg = (n: number) => `${formatNumber(n)} kg`;
  return {
    now: kg(current), before: kg(previous), change: change === null ? '' : `${change > 0 ? '+' : ''}${change}%`, up: (change ?? 0) >= 0,
    // uma data sim, outra não, até a semana atual: com 12 px, as oito não cabem lado a lado
    weeks: weeks.map((w, i) => ({ kg: w.volume, label: i % 2 ? `${w.start.slice(8, 10)}/${w.start.slice(5, 7)}` : '' })),
    said: `Volume das últimas 8 semanas: ${weeks.map(w => kg(w.volume)).join(', ')}`,
    foot: `Semanas de ${WEEK_SPAN[weekStartSetting(data.settings)]}; semana sem treino aparece como zero. ${volumeBasis(data)}`
  };
}

const WEEK_FIRST = { seg: 'segunda', dom: 'domingo', sab: 'sábado' };
export interface SetsRow { group: string; sets: number; min: number; max: number; status: GroupWeek['status']; note: string; said: string }

export function setsView(data: AppData, now: Date): { intro: string; rows: SetsRow[] } {
  return {
    intro: `Séries diretas de cada grupo desde ${WEEK_FIRST[weekStartSetting(data.settings)]}. Drop-set e rest-pause contam; grupos que só ajudam, não. A faixa é uma referência que você pode ajustar.`,
    rows: weeklySets(data, now).map(({ group, sets, target: { min, max }, status, missing }) => {
      const note = status === 'falta' ? `faltam ${missing}` : status;
      return { group, sets, min, max, status, note, said: `${group}: ${sets} séries, faixa de ${min} a ${max}, ${note}` };
    })
  };
}

export const groupsView = (data: AppData, now: Date) => ({
  rows: muscleBalance(data, now).map(({ group, sets }) => ({ group, sets, said: `${group}: ${plural(sets, 'série', 'séries')}` })), untrained: [...untrainedGroups(data, now)] as string[]
});

const RECOVERY_LABEL: Record<RecoveryStatus, string> = { recuperado: 'Recuperado', recuperando: 'Recuperando', cansado: 'Cansado' };
/** Nomes curtos para caber na coluna. */
const shortGroup = (g: string) => g.replace(/^Pernas \((.+)\)$/, '$1').replace('Posterior/Glúteo', 'Posterior/glúteo');

export function recoveryView(data: AppData, now: Date) {
  const list = muscleRecovery(data, now);
  return {
    intro: list.some(r => r.status !== 'recuperado') ? 'Estimativa pelo que você treinou e há quantas horas: grupos grandes e muitas séries levam mais tempo.' : 'Pela estimativa, todos os grupos já descansaram. Se algo ainda dói, vá mais leve.',
    rows: list.map(({ group, pct, status, readyAt }) => {
      const ready = readyAt ? readyText(readyAt, now) : '', label = RECOVERY_LABEL[status];
      return {
        group, name: shortGroup(group), percent: pct, status, note: ready && status !== 'recuperado' ? `${label} · previsão: ${ready}` : '',
        said: `${group}: ${pct}%, ${label.toLowerCase()}${ready ? `, previsão ${ready}` : ''}`
      };
    })
  };
}

/** `weaker`: o lado mais fraco do par, se há um. */
export const balanceView = (data: Pick<AppData, 'workouts'>, today: DateKey) => liftBalance(data.workouts, today).map(p => ({
  a: `${LIFT_NAME[p.a]} ${formatNumber(Math.round(p.aKg))} kg`, b: `${LIFT_NAME[p.b]} ${formatNumber(Math.round(p.bKg))} kg`,
  weaker: p.weaker === p.a ? 'a' : p.weaker === p.b ? 'b' : null, text: p.text
}));

/** Tudo o que a tela mostra, para comparar com o Kotlin. */
export const statsView = (data: AppData, now: Date) => ({
  blocks: statsBlocks(data, now), heat: heatView(data, now), volume: volumeView(data, now), series: setsView(data, now), groups: groupsView(data, now), recovery: recoveryView(data, now),
  balance: balanceView(data, toDateKey(now))
});

/** Uma linha por cartão, para o relatório do aparelho comparar com o Kotlin. A sequência já vai nas recompensas. */
export function statsLines(data: AppData, now: Date): string[] {
  const v = statsView(data, now), { volume } = v;
  return [
    v.blocks.filter(b => b.label !== 'Sequência').map(b => `${b.label} ${b.value} ${b.hint}`.trim()).join(' | '), v.heat.said,
    [volume.now, volume.before, volume.change, volume.weeks.map(w => w.label).join(' '), volume.foot].join(' | '),
    [v.series.intro, ...v.series.rows.map(r => r.said)].join(' | '), [...v.groups.rows.map(r => r.said), ...v.groups.untrained].join(' | '),
    [v.recovery.intro, ...v.recovery.rows.flatMap(r => [r.said, r.note])].join(' | '), v.balance.map(p => `${p.a} ${p.b} ${p.weaker} ${p.text}`).join(' | ')
  ];
}
