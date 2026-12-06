import { expect, test } from '@playwright/test';

test('Y2, Y22 e a evolução: digitar um treino passado, vê-lo no calendário e a escolha que fica', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 11, 6, 10));
  await page.goto('/');
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Histórico' }).click();

  // Y2: sem plano, abre direto em Digitando
  await page.getByRole('button', { name: '+ Registrar treino passado' }).click();
  const sheet = page.getByRole('dialog', { name: 'Registrar treino passado' });
  await expect(sheet.getByRole('tab', { name: 'Digitando' })).toHaveAttribute('aria-selected', 'true');
  await sheet.getByLabel('Nome do treino (opcional)').fill('Peito e perna');
  const box = sheet.getByLabel('Exercícios, um por linha');
  await box.fill('Supino reto 3x10 60\nAgachamento\nEsteira 20min 3km');
  const preview = sheet.getByRole('region', { name: 'O que o app entendeu' });
  await expect(preview).toContainText('Supino Reto (Barra) · 3 × 10 · 60 kg');
  await expect(preview).toContainText('Faltam as séries e as repetições');
  await expect(preview).toContainText('Esteira · 20 min · 3 km');
  await expect(sheet.getByRole('button', { name: 'Corrija a linha marcada' })).toBeDisabled();
  await box.fill('Supino reto 3x10 60\nAgachamento 4x8 80kg\nEsteira 20min 3km');
  await sheet.getByRole('button', { name: 'Salvar treino (3 exercícios)' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('Peito e perna').first()).toBeVisible();

  // Y22: o calendário do mês, e a escolha fica depois de recarregar
  await page.getByRole('button', { name: 'Calendário', exact: true }).click();
  const cal = page.getByRole('region', { name: 'Calendário de dezembro de 2026' });
  await expect(cal).toContainText('1 treino');
  await expect(cal.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();
  await expect(cal.getByRole('button', { name: 'Mês anterior' })).toBeDisabled();
  const day = cal.getByRole('button', { name: /^5 de dezembro, Peito e perna/ });
  await expect(day).toContainText('Peito e perna');
  await page.screenshot({ path: 'test-results/calendario.png' });
  await day.click();
  await expect(page.getByRole('region', { name: /^Treinos de/ })).toContainText('Peito e perna');
  await page.waitForTimeout(400); // o app salva 250 ms depois da mudança
  await page.reload();
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await expect(page.getByRole('region', { name: 'Calendário de dezembro de 2026' })).toBeVisible();

  // a evolução do exercício lembra a escolha ao sair da aba e voltar
  await page.getByRole('tab', { name: 'Estatísticas' }).click();
  const select = page.getByRole('combobox', { name: 'Exercício' });
  const second = await select.locator('option').nth(1).getAttribute('value');
  await select.selectOption(second!);
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await page.getByRole('tab', { name: 'Estatísticas' }).click();
  await expect(page.getByRole('combobox', { name: 'Exercício' })).toHaveValue(second!);
  expect(errors).toEqual([]);
});
