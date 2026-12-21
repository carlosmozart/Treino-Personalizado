// Contraste dos textos em todas as combinações de tema e época: mínimo de 4,5 (WCAG AA).
import { expect, test } from 'vitest';
import css from '../index.css?raw';

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const block = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/g)].map(m => [m[1]!, m[2]!]));
}
const luminance = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

const dark = tokens('@theme');
const light = { ...dark, ...tokens(':root[data-theme="light"]') };
const themes = {
  escuro: dark,
  claro: light,
  'escuro, Halloween': { ...dark, ...tokens(':root[data-season="halloween"]') },
  'claro, Halloween': { ...light, ...tokens(':root[data-theme="light"][data-season="halloween"]') },
  'escuro, Natal': { ...dark, ...tokens(':root[data-season="natal"]') },
  'claro, Natal': { ...light, ...tokens(':root[data-theme="light"][data-season="natal"]') }
};

test.each(Object.entries(themes))('textos legíveis no tema %s', (_name, t) => {
  for (const text of ['ink', 'muted', 'faint']) for (const back of ['page', 'surface', 'surface-2']) {
    expect(contrast(t[text]!, t[back]!), `${text} sobre ${back}`).toBeGreaterThanOrEqual(4.5);
  }
});
