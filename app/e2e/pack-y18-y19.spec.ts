import { expect, test } from '@playwright/test';

test('Y18: a porta 24 é um agradecimento, com o presente aberto', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 24, 10));
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  const advent = page.getByRole('region', { name: 'Calendário do advento' });
  await advent.getByRole('button', { name: 'Abrir a porta de hoje (24)' }).click();
  const door = page.getByRole('dialog', { name: 'Porta 24 · Obrigado' });
  await expect(door).toContainText('Obrigado por treinar com a gente em 2026');
  await expect(door).toContainText('cada ideia, cada problema relatado');
  await expect(door.locator('svg.nt-open')).toHaveCount(1);
  // sem treinos no ano, os números não aparecem
  await expect(door.getByRole('definition')).toHaveCount(0);
});

test('Y19: neve na borda dos cartões, com formatos diferentes, e sem neve no treino', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 11, 8, 19));
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar Em casa 3×' }).click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByTestId('natal')).toBeVisible();

  const snow = await page.locator('main section.rounded-2xl').evaluateAll(els => els.map(e => getComputedStyle(e).backgroundImage));
  expect(snow.length).toBeGreaterThan(3);
  expect(snow.every(b => b.includes('svg'))).toBe(true);
  // vizinhos não ficam iguais
  for (let i = 1; i < Math.min(snow.length, 10); i++) expect(snow[i]).not.toBe(snow[i - 1]);

  // sem as cores da época, sem neve
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('switch', { name: /^Cores da época/ }).uncheck();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  expect(await page.locator('main section.rounded-2xl').first().evaluate(e => getComputedStyle(e).backgroundImage)).toBe('none');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('switch', { name: /^Cores da época/ }).check();

  // no treino, nada de neve nos cartões dos exercícios
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  expect(await page.getByRole('article').first().evaluate(e => getComputedStyle(e).backgroundImage)).toBe('none');
  expect(errors).toEqual([]);
});
