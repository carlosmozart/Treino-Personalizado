import { expect, test, type Page } from '@playwright/test';

async function abc(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 18)); // segunda: treino A
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
}

test('Y5: organizar o Início, esconder e mudar de lugar, e a escolha fica', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Peso' })).toBeVisible();

  await page.getByRole('button', { name: 'Organizar o Início' }).click();
  const sheet = page.getByRole('dialog', { name: 'Organizar o Início' });
  await expect(sheet.getByRole('switch', { name: 'Mostrar Treino de hoje' })).toBeDisabled();
  await sheet.getByRole('switch', { name: 'Mostrar Peso' }).uncheck();
  // a sequência sobe duas vezes: passa para antes do plano
  await sheet.getByRole('button', { name: 'Subir Sequência, semana e treinos' }).click();
  await sheet.getByRole('button', { name: 'Subir Sequência, semana e treinos' }).click();
  await sheet.getByRole('button', { name: 'Pronto' }).click();
  await expect(page.getByRole('region', { name: 'Peso' })).toHaveCount(0);

  // a sequência passou para antes do plano
  const order = await page.locator('main section[aria-label]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
  expect(order.indexOf('Progresso')).toBeLessThan(order.indexOf('Plano de treino'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Peso' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Organizar o Início' }).click();
  await page.getByRole('button', { name: 'Voltar ao padrão' }).click();
  await page.getByRole('button', { name: 'Pronto' }).click();
  await expect(page.getByRole('region', { name: 'Peso' })).toBeVisible();
});

test('Y13: o treino feito hoje ganha uma linha no Início, que abre o resumo', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: /^Começar / }).first().click();
  await page.getByRole('article').first().getByRole('button', { name: 'Série 1 feita' }).click();
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  await expect(page.getByRole('heading', { name: 'Treino salvo' })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();

  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const done = page.getByRole('region', { name: 'Feito hoje' });
  await expect(done).toContainText('A: Peito, ombro e tríceps');
  await done.getByRole('button', { name: /^Abrir .*A: Peito/ }).click();
  await expect(page.getByRole('heading', { name: 'Treino salvo' })).toBeVisible();
});

test('Y12: drop-set no plano abre o treino com a última série marcada', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  const day = page.getByRole('article', { name: 'Segunda' });
  await day.getByText('Supino Reto (Barra)', { exact: true }).click();
  await day.getByRole('combobox', { name: 'Técnica nas últimas séries de Supino Reto (Barra)' }).selectOption('drop');
  await expect(day.getByText(/^3 × 10 \+ 1 drop-set/)).toBeVisible();

  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  await expect(card.getByRole('button', { name: /^Série 4: opções, drop-set/ })).toBeVisible();
  await expect(card.getByRole('button', { name: /^Série 3: opções$/ })).toBeVisible();
});

test('Y12: marcou drop-set no treino, o app pergunta se fica no plano', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  await card.getByRole('button', { name: /^Série 4: opções/ }).click();
  await page.getByRole('button', { name: /Marcar como drop-set/ }).click();
  const ask = page.getByRole('group', { name: 'Salvar no plano' });
  await expect(ask).toContainText('Fazer a última série de Supino Reto (Barra) sempre em drop-set?');
  await ask.getByRole('button', { name: 'Salvar no plano' }).click();
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await expect(page.getByText(/^3 × 10 \+ 1 drop-set/).first()).toBeVisible();
});

test('Y10 e Y11: vários equipamentos na Biblioteca e semana começando no sábado', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Biblioteca' }).click();
  const lib = page.getByRole('dialog', { name: 'Biblioteca de exercícios' });
  const count = lib.getByText(/^\d+ exercícios?$/);
  await lib.getByRole('group', { name: 'Equipamento' }).getByRole('button', { name: 'Halteres' }).click();
  const halteres = Number((await count.textContent())!.split(' ')[0]);
  await lib.getByRole('group', { name: 'Equipamento' }).getByRole('button', { name: 'Polia' }).click();
  await expect(lib.getByRole('group', { name: 'Equipamento' }).getByRole('button', { name: 'Halteres' })).toHaveAttribute('aria-pressed', 'true');
  expect(Number((await count.textContent())!.split(' ')[0])).toBeGreaterThan(halteres);
  await lib.getByRole('button', { name: 'Fechar' }).click();

  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Avisos e semana/ }).click();
  await page.getByRole('radio', { name: 'Sábado' }).click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByLabel('Esta semana').getByRole('listitem').first()).toHaveAttribute('aria-label', /^Sábado 28/);
});
