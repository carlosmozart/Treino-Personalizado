import { expect, test } from '@playwright/test';

test('KT08: a meta de água escolhida no Perfil vale no Início', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar peso' }).click();
  await page.getByRole('textbox', { name: /^Peso de .* em kg$/ }).fill('80');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('litros por dia, sugestão')).toBeVisible();
  const goal = page.getByRole('textbox', { name: /^Minha meta de água em ml/ });
  await goal.fill('2000');
  await goal.blur();
  await expect(page.getByText('litros por dia, sua meta')).toBeVisible();
  await goal.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/saude-agua.png' });
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Água' }).getByText(/2(\.000|,0+)? ?(ml|L|litros)/).first()).toBeVisible();
  expect(errors).toEqual([]);
});
