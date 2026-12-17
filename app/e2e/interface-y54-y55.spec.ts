import { expect, test } from '@playwright/test';

test('Y54: na lista de treinos, os dias de descanso ficam numa linha só (hoje continua com o cartão)', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 10)); // terça, dia de descanso no ABC 3×
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();

  // hoje (terça, descanso) segue em cartão; os três treinos também
  await expect(page.getByRole('article')).toHaveCount(4);
  await expect(page.getByRole('article').first()).toContainText('Hoje');
  await expect(page.getByTestId('dias-de-descanso')).toHaveText('Descanso: quinta, sábado e domingo');
  await page.screenshot({ path: 'test-results/descanso-numa-linha.png' });
});

test('Y55: liga/desliga em formato de pílula; caixas de marcar seguem quadradas', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  const sw = page.getByRole('switch').first();
  await sw.scrollIntoViewIfNeeded();
  const box = (await sw.boundingBox())!;
  expect(box.width).toBeGreaterThan(box.height * 1.4);
  const before = await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({ checked: !before });
});
