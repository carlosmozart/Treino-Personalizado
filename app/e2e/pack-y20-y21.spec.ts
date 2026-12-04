import { expect, test, type Page } from '@playwright/test';

/** Põe "fotos" de mentira (PNG 300 × 400 de uma cor cada) num campo de arquivo, feitas no próprio navegador. */
async function addPhotos(page: Page, label: string, colors: string[]) {
  await page.evaluate(async ({ label, colors }) => {
    const input = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
    const dt = new DataTransfer();
    for (const [i, c] of colors.entries()) {
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 400;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 300, 400);
      const blob = await new Promise<Blob>(r => canvas.toBlob(b => r(b!), 'image/png'));
      dt.items.add(new File([blob], `foto-${i}.png`, { type: 'image/png' }));
    }
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, { label, colors });
}

async function openPhotos(page: Page) {
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Metas' }).click();
  const card = page.getByRole('region', { name: 'Fotos de progresso' });
  await card.getByRole('button').first().click();
  return page.getByRole('dialog', { name: 'Fotos de progresso' });
}

test('Y20: fotos de progresso: guardar, comparar, mudar a pose, excluir e a cópia em arquivo', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  const sheet = await openPhotos(page);
  await expect(sheet).toBeVisible();

  await addPhotos(page, 'Escolher fotos de progresso', ['#c33', '#3c3']);
  await expect(sheet.getByRole('status')).toHaveText('2 fotos guardadas.');
  await expect(sheet.getByRole('button', { name: /^Foto de / })).toHaveCount(2);

  // comparar: lado a lado e deslizando
  await sheet.getByRole('button', { name: 'Comparar duas fotos' }).click();
  const compare = page.getByRole('dialog', { name: 'Comparar fotos' });
  await expect(compare.getByRole('img', { name: /^Antes: / })).toBeVisible();
  await expect(compare.getByRole('img', { name: /^Depois: / })).toBeVisible();
  await compare.getByRole('radio', { name: 'Deslizar' }).click();
  await compare.getByRole('slider', { name: 'Divisão entre as fotos' }).fill('30');
  await compare.getByRole('button', { name: 'Fechar a comparação' }).click();
  await expect(compare).toHaveCount(0);

  // cópia em arquivo, antes de apagar
  const [download] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Salvar cópia das fotos' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^treino-fotos-\d{4}-\d{2}-\d{2}\.json$/);

  // uma foto aberta: pose e excluir
  await sheet.getByRole('button', { name: /^Foto de / }).first().click();
  const viewer = page.getByRole('dialog', { name: /^Foto de / });
  await viewer.getByRole('combobox', { name: 'Pose' }).selectOption('lado');
  page.once('dialog', d => d.accept());
  await viewer.getByRole('button', { name: 'Excluir' }).click();
  await expect(sheet.getByRole('button', { name: /^Foto de / })).toHaveCount(1);

  // restaurar a cópia: volta só a que faltava
  await sheet.getByLabel('Arquivo com a cópia das fotos').setInputFiles((await download.path())!);
  await expect(sheet.getByRole('status')).toHaveText('1 foto restaurada (1 já estava aqui).');
  await expect(sheet.getByRole('button', { name: /^Foto de / })).toHaveCount(2);

  // ficam no aparelho depois de recarregar
  await page.reload();
  const again = await openPhotos(page);
  await expect(again.getByRole('button', { name: /^Foto de / })).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('Y20: lembrete de foto no Início depois de N semanas, com "daqui a uma semana"', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 1, 10));
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  const sheet = await openPhotos(page);
  await addPhotos(page, 'Tirar foto de progresso', ['#36c']);
  await expect(sheet.getByRole('status')).toHaveText('Foto guardada.');
  await sheet.getByRole('combobox', { name: 'Lembrar de tirar foto' }).selectOption('2');
  await page.waitForTimeout(400);

  await page.clock.setFixedTime(new Date(2026, 10, 20, 10));
  await page.reload();
  const notice = page.getByRole('region', { name: 'Hora da foto de progresso' });
  await expect(notice).toContainText('A última foi há 3 semanas');
  await notice.getByRole('button', { name: 'Daqui a uma semana' }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Hora da foto de progresso' })).toHaveCount(0);
});

test('Y21: busca nos ajustes acha pelo nome ou por outras palavras e leva até a linha', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Buscar nos ajustes' });
  await search.fill('tela');
  const results = page.getByRole('list', { name: 'Ajustes encontrados' });
  await results.getByRole('button', { name: /^Manter a tela ligada no treino/ }).click();
  await expect(results).toHaveCount(0);
  // o bloco "Durante o treino" abriu e a linha ficou destacada
  await expect(page.locator('[data-ajuste="Manter a tela ligada no treino"]')).toHaveClass(/help-flash/);
  await expect(page.getByRole('switch', { name: 'Manter a tela ligada no treino' })).toBeVisible();

  await search.fill('escuro');
  await results.getByRole('button', { name: /^Tema/ }).click();
  await expect(page.locator('[aria-label="Tema"]')).toHaveClass(/help-flash/);

  await search.fill('xyzzy');
  await expect(page.getByRole('status').filter({ hasText: 'Nenhum ajuste com "xyzzy"' })).toBeVisible();
});
