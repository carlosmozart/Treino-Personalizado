import { expect, test, type Page } from '@playwright/test';

async function abc(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 18)); // segunda: treino A
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
}

test('Y48: a carga com halteres anda nos halteres que você tem', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await abc(page);
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Carga e progressão/ }).click();
  await page.getByRole('textbox', { name: 'Halteres que você tem' }).fill('2-20/2; 22,5; 25');
  await expect(page.getByText('12 halteres: 2, 4, 6 … 25. A carga dos exercícios com halteres anda neles.')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar os halteres' }).click();
  await expect(page.getByRole('button', { name: 'Salvar os halteres' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Inclinado (Halteres)' });
  await expect(card.getByText('Seus halteres')).toBeVisible();
  const first = card.getByRole('textbox', { name: 'Carga da série 1', exact: true });
  await first.fill('13');
  await first.blur();
  await card.getByRole('button', { name: 'O próximo halter' }).click();
  await expect(first).toHaveValue('14');
  await card.getByRole('button', { name: 'O próximo halter' }).click();
  await expect(first).toHaveValue('16');
  await card.getByRole('button', { name: 'O halter anterior' }).click();
  await expect(first).toHaveValue('14');
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/seus-halteres.png' });
  expect(errors).toEqual([]);
});

test('Y47 e Y49: recuperação na semana e mais treinos numa data', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await abc(page);
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const week = page.getByRole('region', { name: 'Esta semana' });

  // Y47: atividade e recuperação em pontos separados, com a legenda
  await week.getByRole('button', { name: 'Registrar atividade ou recuperação' }).click();
  let sheet = page.getByRole('dialog', { name: 'Registrar atividade' });
  await sheet.getByRole('radio', { name: 'Sauna' }).click();
  await sheet.getByRole('button', { name: '15 min', exact: true }).click();
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(week.getByTestId('legenda-da-semana')).toHaveText('treinorecuperação');
  await expect(week.locator('[data-dot="recuperacao"]')).toHaveCount(1);
  await expect(week.locator('[data-dot="atividade"]')).toHaveCount(0);

  // Y49: terça (descanso no plano) com o treino B; hoje com o C depois do A
  await week.getByRole('button', { name: 'Mais treinos ou falta em Terça 1' }).click();
  sheet = page.getByRole('dialog', { name: 'Terça, 1' });
  const extras = sheet.getByRole('group', { name: 'Mais treinos neste dia' });
  await extras.getByRole('button', { name: /^B: Costas/ }).click();
  await expect(extras.getByRole('button', { name: /^B: Costas/ })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(week.getByTestId('treinos-a-mais')).toContainText(/^Terça: mais B:/);
  await expect(week.getByRole('listitem', { name: /^Terça 1, mais: B:/ })).toBeVisible();

  await week.getByRole('button', { name: 'Mais treinos ou falta em Segunda 30' }).click();
  await page.getByRole('dialog', { name: 'Segunda, 30' }).getByRole('group', { name: 'Mais treinos neste dia' }).getByRole('button', { name: /^C: Pernas/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText(/^Depois, no mesmo dia: C:/)).toBeVisible();
  await expect(week.getByTestId('legenda-da-semana')).toHaveText('treinotreino a maisrecuperação');
  await week.screenshot({ path: 'test-results/semana-pontos-e-extras.png' });

  // feito o A, o C vira um botão
  await page.getByRole('button', { name: 'Já treinei hoje, só marcar presença' }).click();
  await expect(page.getByRole('button', { name: /^Começar também: C:/ })).toBeVisible();
  expect(errors).toEqual([]);
});
