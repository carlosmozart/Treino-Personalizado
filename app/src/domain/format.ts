// Números, contagens e datas curtas em português, para as contas que já saem como texto. A interface usa ui/format.
import { fromDateKey, type DateKey } from './dates';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Número com vírgula, até duas casas (41,25 kg aparece como é). */
export function formatNumber(n: number): string {
  const r = Math.round(n * 100) / 100;
  const [int = '0', dec] = String(Math.abs(r)).split('.');
  // Y56: ponto nos milhares, como se escreve em português (11.250 passos, 1.519 kg)
  return `${r < 0 ? '-' : ''}${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${dec ? `,${dec}` : ''}`;
}

/** "2026-10-02" → "2 out". */
export function shortDate(key: DateKey): string {
  const d = fromDateKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
