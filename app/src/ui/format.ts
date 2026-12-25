// Formatação para a interface, em português.
import type { DayKey } from '../domain/ai-plan';
import { fromDateKey, type DateKey } from '../domain/dates';
import { formatNumber, plural, shortDate } from '../domain/format';
import { DAY_FULL_NAMES, type PlanDay } from '../domain/model';

export { formatNumber, plural, shortDate };

/**
 * Distância de uma data até hoje (R6): "hoje", "ontem", "há 3 dias", "há 2 semanas",
 * "há 4 meses", "há 1 ano". Datas futuras viram "hoje".
 */
export function relativeDate(key: DateKey, today: DateKey): string {
  const days = Math.round((fromDateKey(today).getTime() - fromDateKey(key).getTime()) / 86_400_000);
  if (days <= 0) return 'hoje';
  if (days === 1) return 'ontem';
  if (days < 14) return `há ${days} dias`;
  if (days < 60) return `há ${Math.floor(days / 7)} semanas`;
  if (days < 365) return `há ${Math.floor(days / 30)} meses`;
  const years = Math.floor(days / 365);
  return `há ${plural(years, 'ano', 'anos')}`;
}

/** Segundos → "1:05" (ou "1:02:05"). */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/**
 * Título do dia sem repetir o sufixo (O2: "Domingo: Extra (Opcional) (Opcional)").
 * Dia sem nome vira o nome da semana.
 */
export function dayTitle(day: PlanDay, key: DayKey): { title: string; optional: boolean } {
  const title = day.name.trim() || DAY_FULL_NAMES[key];
  return { title: title.replace(/\s*\(opcional\)\s*$/i, ''), optional: day.optional || /\(opcional\)\s*$/i.test(title) };
}

/** "a", "a e b", "a, b e c". */
export function listPt(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}
