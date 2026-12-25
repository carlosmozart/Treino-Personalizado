// KT16: o que a página manda para a tela Sobre em Kotlin. O arquivo de exemplo é lido pelo teste do Kotlin
// (AboutScreenTest). Mudou de propósito? `npx vitest run native-about -u`.
import { beforeEach, expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../../domain/model';
import { useErrorLog } from '../../platform/error-log';
import { aboutInput } from './NativeAbout';

beforeEach(() => useErrorLog.setState({ entries: [], notice: null }));
const plain = new Date('2026-10-12T13:00:00Z');

test('o exemplo que o Kotlin lê', async () => {
  const input = aboutInput({ ...DEFAULT_SETTINGS, theme: 'light', accent: 'roxo', textScale: 'grande' }, plain);
  expect(input.look).toEqual({ theme: 'light', season: null, accent: '#7c3aed', textPercent: 120 });
  expect(input.errors).toBeNull();
  expect(input.problemUrl).toMatch(/^https:\/\/github\.com\/.+\/issues\/new\?/);
  // as novidades mudam a cada versão, e o endereço leva o navegador: o exemplo fica com valores fixos
  const example = { ...input, version: '3.43.0', notes: input.notes.slice(0, 1).map(() => ({ version: '3.43.0', items: ['Primeira novidade.', 'Segunda novidade.'] })), problemUrl: 'https://github.com/exemplo/issues/new', errors: 'Versão 3.43.0\nerro de exemplo' };
  await expect(`${JSON.stringify(example, null, 1)}\n`).toMatchFileSnapshot('../../platform/fixtures/about-input.json');
});

test('abre com as cores da época, e sem passar do que o Android aceita entre telas', () => {
  const xmas = aboutInput({ ...DEFAULT_SETTINGS, accent: 'rosa' }, new Date('2026-12-24T13:00:00Z'));
  expect(xmas.look).toMatchObject({ season: 'natal', accent: '#b91c1c', theme: 'system' });
  for (let i = 0; i < 60; i++) useErrorLog.getState().report(new Error('x'.repeat(9000)));
  const input = aboutInput(DEFAULT_SETTINGS, plain);
  expect(input.errors!.length).toBeLessThanOrEqual(40_000);
  expect(JSON.stringify(input).length).toBeLessThan(150_000);
});
