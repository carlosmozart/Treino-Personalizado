import { expect, test } from '@playwright/test';

/** KT07: "Montar meu plano" dá os dias pedidos, e a rotação deixa corrigir o próximo treino. */
test('C3: cinco dias pedidos são cinco no plano salvo; menos dias só se a pessoa escolher', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10));
  await page.goto('/');
  await page.getByRole('button', { name: 'Montar meu plano' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Montar meu plano' });
  for (const answer of [/^Ganhar massa/, /^Na academia/, /^5 dias/, /^Estou começando/, /^Sim, sempre/]) await sheet.getByRole('button', { name: answer }).click();
  await expect(sheet.getByText('5 treinos por semana.')).toBeVisible();
  await page.screenshot({ path: 'test-results/montar-cinco-dias.png' });
  // a alternativa troca a prévia e continua sem salvar
  await sheet.getByRole('button', { name: 'Ver com 3 dias' }).click();
  await expect(sheet.getByRole('heading', { name: 'Corpo inteiro 3×' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Refazer as perguntas' }).click();
  for (const answer of [/^Ganhar massa/, /^Em casa/, /^2 dias/, /^Estou começando/, /^Sim, sempre/]) await sheet.getByRole('button', { name: answer }).click();
  await sheet.getByRole('button', { name: 'Usar este plano' }).click();
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await expect(page.getByText('Em casa 2×').first()).toBeVisible();
  for (const day of ['Segunda', 'Quinta']) await expect(page.getByRole('article', { name: day }).getByText('Flexão de Braço (Solo)', { exact: true })).toBeVisible();
  for (const day of ['Quarta', 'Sexta']) await expect(page.getByRole('article', { name: day }).getByText('Flexão de Braço (Solo)', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('rotação: tocar num treino da volta faz dele o próximo', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 10));
  await page.goto('/');
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
  await page.getByRole('radio', { name: 'Rotação A/B/C' }).click();
  const volta = page.getByRole('list', { name: 'Ordem da volta' });
  await expect(volta.getByRole('listitem').first()).toContainText('próximo');
  await page.getByRole('button', { name: /^Fazer do 3º da volta o próximo/ }).click();
  await expect(volta.getByRole('listitem').nth(2)).toContainText('próximo');
  await expect(page.getByText(/Próximo: treino C \(2 de 3 da volta\)/)).toBeVisible();
  await volta.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/volta-corrigida.png' });
  // a gravação espera um instante depois da última mudança (como nos outros testes)
  await page.waitForTimeout(400);
  await page.reload();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByText('C: Pernas').first()).toBeVisible();
});
