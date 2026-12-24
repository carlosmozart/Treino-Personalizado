import { expect, test, type Page } from '@playwright/test';

async function abc(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 18)); // segunda: treino A (peito)
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
}

async function typedWorkout(page: Page, date: string, lines: string, count: number) {
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await page.getByRole('button', { name: '+ Registrar treino passado' }).click();
  const sheet = page.getByRole('dialog', { name: 'Registrar treino passado' });
  await sheet.getByRole('tab', { name: 'Digitando' }).click();
  await sheet.getByLabel('Data').fill(date);
  await sheet.getByLabel('Exercícios, um por linha').fill(lines);
  await sheet.getByRole('button', { name: `Salvar treino (${count} exercícios)` }).click();
}

test('M29, V15 e M44: recuperação por músculo, dica no Início e equilíbrio entre exercícios', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await abc(page);
  await typedWorkout(page, '2026-11-29', 'Supino reto 4x10 100\nCrucifixo com halteres 4x12 14\nRemada curvada 3x5 60', 3);

  await page.getByRole('tab', { name: 'Estatísticas' }).click();
  const rec = page.getByRole('region', { name: 'Recuperação por músculo' });
  await expect(rec.getByRole('listitem', { name: /^Peito: \d+%, (cansado|recuperando), previsão / })).toBeVisible();
  await expect(rec.getByRole('listitem', { name: 'Panturrilha: 100%, recuperado' })).toBeVisible();
  const balance = page.getByRole('region', { name: 'Equilíbrio entre exercícios' });
  await expect(balance).toContainText(/Remada curvada uns \d+% abaixo do comum para o seu supino reto/);
  await rec.screenshot({ path: 'test-results/recuperacao-por-musculo.png' });

  // o treino de hoje (A: peito) avisa que o peito ainda se recupera de ontem
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByTestId('dica-recuperacao')).toContainText(/^Peito( e [a-zê]+)? ainda se recupera/);
  expect(errors).toEqual([]);
});

test('Y36: 5/3/1 no exercício do plano, com a TM e a semana do ciclo', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  const day = page.getByRole('article', { name: 'Segunda' });
  await day.getByText('Supino Reto (Barra)', { exact: true }).click();
  await day.getByRole('checkbox', { name: '5/3/1 (cargas pela carga máxima de treino)' }).check();
  await day.getByRole('textbox', { name: 'Carga máxima de treino de Supino Reto (Barra)' }).fill('100');
  await expect(day.getByText('Hoje: 65 × 5 · 75 × 5 · 85 × 5+')).toBeVisible();
  await expect(day.getByText('Treino 1 de 4 do ciclo:', { exact: false })).toBeVisible();
  await expect(day.getByText(/^5\/3\/1 · TM 100 kg/)).toBeVisible();
  await page.screenshot({ path: 'test-results/plano-531.png', fullPage: true });
  await page.waitForTimeout(400);

  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  await expect(card.getByText('5/3/1 · treino 1 de 4 do ciclo (65% × 5, 75% × 5, 85% × 5+) · TM 100 kg')).toBeVisible();
  await expect(card.getByRole('textbox', { name: 'Carga da série 3' })).toHaveValue('85');
  await expect(card.getByRole('button', { name: 'Série 3: opções, até a falha' })).toBeVisible();
});

test('M48 e Y37: juntar outro treino ao de hoje e fazer mais um treino no mesmo dia', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const before = await page.getByRole('article').count();
  await page.getByRole('button', { name: 'Opções do treino' }).click();
  await page.getByRole('button', { name: 'Trocar ou cancelar treino' }).click();
  await page.getByRole('button', { name: /^Juntar / }).first().click();
  expect(await page.getByRole('article').count()).toBeGreaterThan(before);
  await expect(page.getByText(/ \+ /).first()).toBeVisible();
  await page.getByRole('button', { name: 'Opções do treino' }).click();
  await page.getByRole('button', { name: 'Trocar ou cancelar treino' }).click();
  await page.getByRole('button', { name: 'Cancelar treino', exact: true }).click();

  // Y37: presença marcada, mais um treino hoje
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByRole('button', { name: 'Já treinei hoje, só marcar presença' }).click();
  await page.getByRole('button', { name: 'Fazer mais um treino hoje' }).click();
  const sheet = page.getByRole('dialog', { name: 'Mais um treino hoje' });
  await expect(sheet.getByRole('button', { name: /^Começar / })).not.toHaveCount(0);
  await sheet.getByRole('button', { name: /^Começar / }).first().click();
  await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();
});
