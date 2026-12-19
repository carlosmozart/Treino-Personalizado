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

test('a faixa atrás da barra de status do Android cobre o que rola por baixo dela', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  const strip = page.getByTestId('faixa-da-barra-de-status');
  // no navegador a área segura é 0; no Android 15+ ela tem a altura da barra de status
  await expect(strip).toHaveCSS('position', 'fixed');
  await expect(strip).toHaveCSS('height', '0px');
  // simula a barra de status de 32 px e rola: o conteúdo some por baixo da faixa
  await strip.evaluate(el => { el.style.height = '32px'; });
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  // continua presa no topo e acima dos cartões (z-30; o cabeçalho do treino é z-20)
  expect(await strip.boundingBox()).toMatchObject({ y: 0, height: 32 });
  await expect(strip).toHaveCSS('z-index', '30');
  const bg = await strip.evaluate(el => getComputedStyle(el).backgroundColor);
  const page_bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe(page_bg);
});
