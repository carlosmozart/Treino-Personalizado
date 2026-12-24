import { expect, test, type Page } from '@playwright/test';

async function abc(page: Page) {
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
}

test('Y38: depois do fim do descanso, o relógio conta o que passou; Pular não conta', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 10, 30, 18) });
  await page.goto('/');
  await abc(page);
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  await card.getByRole('button', { name: 'Série 1 feita' }).click();
  await expect(page.getByRole('timer', { name: 'Descanso' })).toBeVisible();
  await page.clock.fastForward('05:23');
  const over = page.getByRole('timer', { name: 'Tempo além do descanso' });
  await expect(over).toContainText('Pronto');
  await expect(over).toContainText(/\+[0-4]:\d\d/);
  await page.screenshot({ path: 'test-results/descanso-passou.png' });
  await over.getByRole('button', { name: 'Parar de contar' }).click();
  await expect(over).toHaveCount(0);

  // pulando, não há o que contar
  await card.getByRole('button', { name: 'Série 2 feita' }).click();
  await page.getByRole('button', { name: 'Pular' }).click();
  await page.clock.fastForward('00:05');
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('Y43, Y44, Y45 e Y46: figuras na prévia, unilaterais na busca, pesagem velha e nome repetido', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 18));
  await page.goto('/');
  await abc(page);

  // Y43: a prévia mostra a figura ao lado do nome
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Durante o treino/ }).click();
  await page.getByRole('switch', { name: 'Abrir o treino numa prévia, com Começar embaixo' }).check();
  await page.getByRole('switch', { name: 'Pedir o peso do dia ao começar o treino' }).check();
  await page.getByRole('button', { name: 'Início', exact: true }).click();

  // Y45: uma pesagem de três semanas atrás chama atenção
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar peso' }).click();
  await page.getByRole('textbox', { name: 'Peso de hoje em kg' }).fill('82,4');
  await page.getByLabel('Data da pesagem').fill('2026-11-09');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('button', { name: 'Registrar peso' }).click();
  const recent = page.getByRole('dialog', { name: 'Registrar peso' }).getByLabel('Últimas pesagens');
  await expect(recent).toContainText('A última pesagem foi há 3 semanas.');
  await expect(recent).toContainText('Últimas: 82,4 kg (há 3 semanas)');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const preview = page.getByRole('region', { name: 'Prévia do treino' });
  await expect(preview.getByRole('listitem').first().locator('span[aria-hidden="true"] svg')).toBeVisible();
  await page.screenshot({ path: 'test-results/previa-com-figuras.png' });
  await preview.getByRole('button', { name: 'Começar', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Peso de hoje' }).getByLabel('Últimas pesagens')).toContainText('A última pesagem foi há 3 semanas.');
  await page.getByRole('button', { name: 'Opções do treino' }).click();
  await page.getByRole('button', { name: 'Trocar ou cancelar treino' }).click();
  await page.getByRole('button', { name: 'Cancelar treino', exact: true }).click();

  // Y44: "um braço" acha os unilaterais
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Biblioteca' }).click();
  await page.getByRole('textbox', { name: 'Buscar na biblioteca' }).fill('remada um braço');
  await expect(page.getByRole('button', { name: /^Remada Unilateral \(Halter\)/ }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();

  // Y46: importar duas vezes o mesmo plano: o segundo ganha um número
  await page.getByRole('button', { name: 'Planos', exact: true }).click();
  for (const name of ['Core', 'Core (2)']) {
    await page.getByLabel('Arquivo do plano').setInputFiles('e2e/fixtures/plano-core.json');
    await page.getByRole('dialog', { name: 'Importar plano' }).getByRole('button', { name: 'Como um plano novo (fica ativo)' }).click();
    await expect(page.getByRole('status')).toHaveText(`Plano “${name}” importado e ativado.`);
  }
});
