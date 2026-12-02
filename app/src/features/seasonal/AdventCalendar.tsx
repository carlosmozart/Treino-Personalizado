// Calendário do advento (V5): 24 portas no Início, de 1º a 24 de dezembro. A de hoje brilha, uma
// que passou espera, e as do futuro ficam fechadas. As abertas ficam guardadas neste aparelho.
import { useMemo, useState } from 'react';
import type { DateKey } from '../../domain/dates';
import { adventDay, adventDoors, canOpenDoor, seasonColors, yearNumbers } from '../../domain/seasonal';
import { grantPrize, hasPrize, PRIZE_INFO, prizeDoors } from '../../domain/prizes';
import { useAppStore } from '../../store';
import { updateSettings } from '../../domain/actions';
import { rpgLookOf, setRpgLook } from '../../domain/rpg';
import { Sheet } from '../../ui/Sheet';
import { Gift } from './natal-art';

const keyOf = (year: string) => `tp-advento-${year}`;
const readOpened = (year: string): number[] => {
  try { return JSON.parse(localStorage.getItem(keyOf(year)) ?? '[]') as number[]; } catch { return []; }
};
const saveOpened = (year: string, doors: number[]) => {
  try { localStorage.setItem(keyOf(year), JSON.stringify(doors)); } catch { /* sem armazenamento: abre de novo */ }
};

export default function AdventCalendar({ today }: { today: DateKey }) {
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  const year = today.slice(0, 4);
  const day = adventDay(today)!;
  const [opened, setOpened] = useState(() => readOpened(year));
  const [showAll, setShowAll] = useState(false);
  const [door, setDoor] = useState<number | null>(null);
  const nums = useMemo(() => (data ? yearNumbers(data, Number(year)) : null), [data, year]);
  const doors = useMemo(() => (nums ? adventDoors(nums) : []), [nums]);
  // Y17: os sábados trazem um presente que fica
  const gifts = useMemo(() => prizeDoors(Number(year)), [year]);
  if (!data) return null;

  const open = (n: number) => {
    if (!canOpenDoor(n, today)) return;
    if (!opened.includes(n)) {
      const next = [...opened, n];
      setOpened(next);
      saveOpened(year, next);
    }
    const gift = gifts.get(n);
    if (gift) run((d, now) => grantPrize(d, gift, now));
    setDoor(n);
  };
  const toChristmas = 25 - day;
  const content = door ? doors[door - 1] : null;
  const gift = door ? gifts.get(door) : undefined;

  return (
    <section aria-label="Calendário do advento" className="relative overflow-hidden rounded-2xl border border-primary/50 bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">Calendário do advento</h2>
          <p className="text-sm text-muted">{toChristmas === 1 ? 'Amanhã é Natal!' : `Faltam ${toChristmas} dias para o Natal.`} Uma porta por dia, até o dia 24.</p>
        </div>
        <Gift size={36} />
      </div>
      <button type="button" onClick={() => open(day)} className="mt-3 h-12 w-full rounded-xl bg-primary text-base font-bold text-white">
        {opened.includes(day) ? `Ver a porta ${day} de novo` : `Abrir a porta de hoje (${day})`}
      </button>
      <button type="button" onClick={() => setShowAll(v => !v)} aria-expanded={showAll} className="mt-1 h-11 w-full rounded-xl text-sm font-semibold text-muted">
        {showAll ? 'Esconder as portas' : 'Ver as 24 portas'}
      </button>
      {showAll && (
        <ol aria-label="Portas do calendário" className="mt-1 grid grid-cols-6 gap-1.5">
          {Array.from({ length: 24 }, (_, i) => i + 1).map(n => {
            const isOpen = opened.includes(n);
            const locked = !canOpenDoor(n, today);
            const missed = !locked && !isOpen && n < day;
            const label = `Porta ${n}${gifts.has(n) ? ', com presente' : ''}${isOpen ? ', aberta' : locked ? `, abre no dia ${n}` : n === day ? ', hoje' : ', esperando você'}`;
            return (
              <li key={n}>
                <button type="button" disabled={locked} onClick={() => open(n)} aria-label={label}
                  className={`relative flex aspect-square w-full items-center justify-center rounded-lg text-sm font-black tabular-nums ${
                    isOpen ? 'bg-surface-2 text-muted' : locked ? 'bg-surface-2/60 text-faint' : 'bg-primary text-white'
                  } ${n === day ? 'ring-2 ring-[var(--color-warning)]' : ''}`}>
                  {isOpen ? '✓' : n}
                  {missed && <span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full bg-white" />}
                  {gifts.has(n) && <span aria-hidden="true" className="absolute -bottom-1 -right-1 text-xs">🎁</span>}
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <Sheet title={door ? `Porta ${door} · ${content?.kind ?? ''}` : 'Porta'} open={door !== null} onClose={() => setDoor(null)}>
        <div className="space-y-3 px-1 pb-3">
          {gift && (
            <div role="status" className="rounded-xl border border-warning/60 bg-surface-2 p-3">
              <p className="font-bold">🎁 Presente que fica: {PRIZE_INFO[gift].title}</p>
              <p className="mt-1 text-sm text-muted">{PRIZE_INFO[gift].text}</p>
              {gift === 'cor-dourada' && data.settings.accent !== 'dourado' && hasPrize(data.settings, gift) && (
                <button type="button" onClick={() => run((d, now) => updateSettings(d, { accent: 'dourado' }, now))}
                  className="mt-2 h-10 rounded-xl bg-primary px-3 text-sm font-bold text-white">Usar o Dourado</button>
              )}
              {gift === 'cor-dourada' && seasonColors(data.settings, today) && (
                <p className="mt-2 text-xs text-faint">Enquanto durar o tema de Natal, vale a cor da época. O Dourado aparece quando ele acabar, ou já, se desligar "Cores da época" em Perfil › Aparência.</p>
              )}
              {gift === 'gorro-natal' && data.rpg?.enabled && hasPrize(data.settings, gift) && !rpgLookOf(data).santaHat && (
                <button type="button" onClick={() => run((d, now) => setRpgLook(d, { ...rpgLookOf(d), santaHat: true }, now))}
                  className="mt-2 h-10 rounded-xl bg-primary px-3 text-sm font-bold text-white">Pôr o gorro no personagem</button>
              )}
            </div>
          )}
          {/* Y18: a porta 24 é o agradecimento, com o presente aberto e os números do ano */}
          {door === 24 && (
            <div className="flex justify-center"><Gift size={72} open /></div>
          )}
          <p className="text-base leading-relaxed">{content?.text}</p>
          {door === 24 && nums && nums.workouts > 0 && (
            <dl aria-label={`Seu ${year}`} className="grid grid-cols-3 gap-2 rounded-xl bg-surface-2 p-3 text-center">
              <div><dt className="text-xs font-semibold text-muted">Treinos</dt><dd className="text-2xl font-black tabular-nums">{nums.workouts}</dd></div>
              <div><dt className="text-xs font-semibold text-muted">Toneladas</dt><dd className="text-2xl font-black tabular-nums">{String(nums.tons).replace('.', ',')}</dd></div>
              <div><dt className="text-xs font-semibold text-muted">Maior sequência</dt><dd className="text-2xl font-black tabular-nums">{nums.longestStreak}</dd></div>
            </dl>
          )}
          <button type="button" onClick={() => setDoor(null)} className="h-12 w-full rounded-xl bg-surface-2 text-base font-bold">Fechar</button>
        </div>
      </Sheet>
    </section>
  );
}
