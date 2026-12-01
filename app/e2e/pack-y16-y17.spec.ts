import { expect, test, type Page } from '@playwright/test';

const advent = (page: Page) => page.getByRole('region', { name: 'Calendário do advento' });

test('Y16: Perfil › Novidades mostra as últimas versões, cada uma com o seu título', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Novidades' }).click();
  const sheet = page.getByRole('dialog', { name: /^Novidades das versões / });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('region', { name: /^Versão / })).toHaveCount(4);
});

test('Y17: a porta de sábado traz um presente que fica (a cor Dourado)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 11, 5, 19)); // sábado
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();

  // antes de abrir, o Dourado não existe
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Dourado' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Início', exact: true }).click();

  await advent(page).getByRole('button', { name: 'Abrir a porta de hoje (5)' }).click();
  const gift = page.getByRole('status').filter({ hasText: 'Presente que fica' });
  await expect(gift).toContainText('A cor de destaque Dourado');
  // no Natal vale a cor da época: o app explica quando o Dourado aparece
  await expect(gift).toContainText('Cores da época');
  await gift.getByRole('button', { name: 'Usar o Dourado' }).click();
  await page.getByRole('button', { name: 'Fechar', exact: true }).last().click();

  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Dourado' })).toHaveAttribute('aria-checked', 'true');
  // sem as cores da época, o Dourado vale na hora
  await page.getByRole('switch', { name: /^Cores da época/ }).uncheck();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim())).toBe('#a16207');

  // nas portas, os sábados aparecem com presente
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await advent(page).getByRole('button', { name: 'Ver as 24 portas' }).click();
  await expect(advent(page).getByRole('button', { name: 'Porta 12, com presente, abre no dia 12' })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('Y17: o presente do dia 19 põe um gorrinho na sequência, e dá para tirar', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 19, 19));
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar Em casa 3×' }).click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();

  const streak = page.getByRole('region', { name: 'Progresso' }).getByRole('definition').first();
  await expect(streak.locator('svg')).toHaveCount(0);
  await advent(page).getByRole('button', { name: 'Abrir a porta de hoje (19)' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Um gorro na sua sequência' })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar', exact: true }).last().click();
  await expect(streak.locator('svg')).toHaveCount(1);

  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('switch', { name: /^Gorrinho de Natal na sequência/ }).uncheck();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(streak.locator('svg')).toHaveCount(0);
});
