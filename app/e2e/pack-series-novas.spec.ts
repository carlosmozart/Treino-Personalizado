import { expect, test } from '@playwright/test';

test('Y40, Y41 e Y42: back-off, falha nas séries escolhidas e o guia de segurar cada repetição', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.install({ time: new Date(2026, 10, 30, 18) }); // segunda: treino A
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();

  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  const day = page.getByRole('article', { name: 'Segunda' });
  await day.getByText('Supino Reto (Barra)', { exact: true }).click();
  await day.getByRole('textbox', { name: 'Carga (kg) de Supino Reto (Barra)' }).fill('100');
  await day.getByRole('combobox', { name: 'Séries depois da primeira de Supino Reto (Barra)' }).selectOption('backoff');
  await day.getByRole('textbox', { name: 'Porcentagem do back-off de Supino Reto (Barra)' }).fill('80');
  await day.getByRole('textbox', { name: 'Repetições do back-off de Supino Reto (Barra)' }).fill('12');
  await day.getByRole('combobox', { name: 'Séries até a falha de Supino Reto (Barra)' }).selectOption('pick');
  // abre com a primeira marcada: marca a 2 e a 3 e tira a 1
  await day.getByRole('button', { name: 'Série 2 até a falha', exact: true }).click();
  await day.getByRole('button', { name: 'Série 3 até a falha', exact: true }).click();
  await day.getByRole('button', { name: 'Série 1 até a falha', exact: true }).click();
  await expect(day.getByRole('button', { name: 'Série 1 até a falha', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await day.getByRole('textbox', { name: 'Segundos segurando cada repetição de Supino Reto (Barra)' }).fill('3');
  await day.getByRole('group', { name: 'Séries até a falha' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/series-novas-plano.png' });
  await day.getByText('Supino Reto (Barra)', { exact: true }).click();
  await expect(day.getByText(/1 × 10 \+ 3 × 12 a 80% · séries 2 e 3 até a falha · segurar 3 s · 100 kg/)).toBeVisible();

  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  await expect(card.getByText('Principal + back-off')).toBeVisible();
  await expect(card.getByText('As séries marcadas com F (2) vão até a falha: anote quantas repetições saíram.')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Série 2: opções, back-off, até a falha' })).toHaveText('F');
  await expect(card.getByRole('button', { name: 'Série 4: opções, back-off' })).toHaveText('4');
  await expect(card.getByRole('textbox', { name: 'Carga da série 2', exact: true })).toHaveValue('80');

  // o guia: prepare, segure, e no fim marca a série
  await card.getByRole('button', { name: 'Guia: segurar 3 s em cada repetição de Supino Reto (Barra)' }).click();
  const guide = page.getByRole('dialog', { name: 'Segurar cada repetição: Supino Reto (Barra)' });
  await expect(guide).toContainText('Série 1: 10 repetições, segurando 3 s em cada uma');
  await guide.getByRole('button', { name: 'Começar o guia' }).click();
  await expect(guide.getByRole('timer', { name: 'Repetição 1 de 10: prepare' })).toBeVisible();
  await page.clock.fastForward(2500);
  await expect(guide.getByRole('timer', { name: 'Repetição 1 de 10: segure' })).toBeVisible();
  await page.screenshot({ path: 'test-results/guia-segurar.png' });
  await page.clock.fastForward('00:50');
  await guide.getByRole('button', { name: 'Marcar a série 1 como feita' }).click();
  await expect(card.getByRole('button', { name: 'Série 1 feita' })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
