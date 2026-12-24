import { expect, test } from '@playwright/test';

// tela baixa: com o descanso numa linha (Y54) a lista de treinos ficou curta
test.use({ viewport: { width: 375, height: 640 } });

test('treino abre no exercício 1, cabeçalho encolhe ao rolar e volta onde estava', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 10)); // terça
  await page.goto('/');
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();

  // a lista rolada até o fim: antes o treino abria com essa rolagem, no último exercício
  const last = page.getByRole('button', { name: /^Começar / }).last();
  await expect(last).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
  await last.click();

  const header = page.locator('[data-workout] > header');
  // nome sem o dia da semana ("Sexta: C: Pernas" → "C: Pernas")
  await expect(header.getByRole('heading', { level: 1 })).toHaveText(/^C: /);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole('article').first()).toBeInViewport();
  // KT09: ajustes, um por vez e trocar ficam num menu só
  await header.getByRole('button', { name: 'Opções do treino' }).click();
  const options = page.getByRole('dialog', { name: 'Opções do treino' });
  for (const name of ['Um exercício por vez', 'Ajustes do treino', 'Trocar ou cancelar treino']) await expect(options.getByRole('button', { name })).toBeVisible();
  await options.getByRole('button', { name: 'Fechar' }).click();
  await page.screenshot({ path: 'test-results/treino-cabecalho-aberto.png' });

  // rolando, fica só o essencial: nome, tempo, pausar, concluir e os números
  await page.evaluate(() => document.getElementById('exercicio-2')!.scrollIntoView({ block: 'start' }));
  await expect(header).toHaveAttribute('data-compacto', '');
  const third = page.locator('#exercicio-2');
  const topBefore = (await third.boundingBox())!.y;
  await expect(header.getByRole('button', { name: 'Opções do treino' })).toHaveCount(0);
  await expect(header.getByRole('button', { name: 'Pausar o treino' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Concluir' })).toBeVisible();
  await expect(header.getByRole('list', { name: 'Exercícios do treino' })).toBeVisible();
  expect((await header.boundingBox())!.height).toBeLessThan(140);
  await page.screenshot({ path: 'test-results/treino-cabecalho-compacto.png' });

  // outra aba e de volta: o treino volta onde estava, não na rolagem da outra tela
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Progresso', level: 1 })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await expect(header).toBeVisible();
  await expect.poll(async () => Math.abs((await third.boundingBox())!.y - topBefore)).toBeLessThan(80);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);

  // de volta ao topo, o cabeçalho completo reaparece
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(header).not.toHaveAttribute('data-compacto', '');
  await expect(header.getByRole('button', { name: 'Opções do treino' })).toBeVisible();
});
