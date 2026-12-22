import { expect, test } from '@playwright/test';

// Y63: a carga de cada exercício sobe no passo escolhido, no treino e no Plano.
test('passo da carga: outro valor digitado muda os botões do treino e aparece no Plano', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article').first();
  const name = (await card.getByRole('button', { name: /^Opções de / }).getAttribute('aria-label'))!.replace('Opções de ', '');
  // na web não há Health Connect: nada de lembrete do relógio
  await expect(page.getByRole('region', { name: 'Lembrete do relógio' })).toHaveCount(0);
  await card.getByRole('textbox', { name: 'Carga da série 1' }).fill('40');
  const buttons = card.getByRole('group', { name: /^Ajustar a carga/ }).getByRole('button');
  await expect(buttons).toHaveText(['−5', '−0,5', '+0,5', '+5', '+10']);

  await card.getByRole('button', { name: /^Opções de / }).click();
  await page.getByRole('button', { name: 'Carga sobe de quanto em quanto: Auto' }).click();
  const sheet = page.getByRole('dialog', { name: 'De quanto em quanto sobe' });
  await sheet.getByRole('radio', { name: '5 kg', exact: true }).click();
  await expect(buttons).toHaveText(['−10', '−5', '+5', '+10']);
  await sheet.getByRole('radio', { name: 'Outro' }).click();
  await sheet.getByRole('textbox').fill('7,5');
  await expect(sheet.getByRole('radio', { name: 'Outro' })).toBeChecked();
  await page.screenshot({ path: 'test-results/passo-carga.png' });
  // fora do limite não grava
  await sheet.getByRole('textbox').fill('0');
  await sheet.getByRole('textbox').blur();
  await expect(sheet.getByRole('textbox')).toHaveValue('7,5');
  await sheet.getByRole('button', { name: 'Fechar' }).click();
  await expect(buttons).toHaveText(['−15', '−7,5', '+7,5', '+15']);
  await buttons.nth(2).click();
  await expect(card.getByRole('textbox', { name: 'Carga da série 1' })).toHaveValue('47,5');
  await card.screenshot({ path: 'test-results/passo-carga-botoes.png' });

  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  const row = page.getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).first();
  await row.click();
  await expect(page.getByRole('button', { name: `Quanto subir a carga de ${name}: 7,5 kg. Mudar` })).toBeVisible();
  expect(errors).toEqual([]);
});
