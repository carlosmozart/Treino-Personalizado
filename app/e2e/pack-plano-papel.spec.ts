import { expect, test, type Page } from '@playwright/test';

async function abc(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 18)); // segunda: treino A
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
}

async function importCore(page: Page, how: 'Como um plano novo (fica ativo)' | RegExp) {
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Planos', exact: true }).click();
  await page.getByLabel('Arquivo do plano').setInputFiles('e2e/fixtures/plano-core.json');
  await page.getByRole('dialog', { name: 'Importar plano' }).getByRole('button', { name: how }).click();
}

test('V18: o plano em PDF, com as figuras', async ({ page }) => {
  // sem a folha de compartilhamento do navegador, o PDF vai para os downloads; guarda o arquivo para conferir
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined });
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (o: Blob | MediaSource) => { (window as unknown as { lastBlob: unknown }).lastBlob = o; return create(o); };
  });
  await abc(page);
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Planos', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Plano em PDF, com as figuras (para imprimir)' }).click();
  await page.getByRole('dialog', { name: 'Plano em PDF' }).getByRole('button', { name: 'Gerar o PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/^plano-.+\.pdf$/);
  await expect(page.getByRole('status')).toHaveText('PDF do plano salvo nos downloads.');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 620, height: 877 });
  const info = await page.evaluate(async () => {
    const blob = (window as unknown as { lastBlob: Blob }).lastBlob;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    // a primeira página na tela, para olhar
    const len = Number(/\/DCTDecode \/Length (\d+)/.exec(text)![1]);
    const at = text.indexOf('stream\n', text.indexOf('/DCTDecode')) + 7;
    const img = document.createElement('img');
    img.id = 'pagina-1';
    img.style.cssText = 'position:fixed;inset:0;z-index:99999;width:100%;background:#fff';
    img.src = URL.createObjectURL(new Blob([bytes.subarray(at, at + len)], { type: 'image/jpeg' }));
    document.body.append(img);
    await img.decode();
    return { type: blob.type, head: text.slice(0, 8), pages: Number(/\/Count (\d+)/.exec(text)![1]), w: img.naturalWidth };
  });
  expect(info).toMatchObject({ type: 'application/pdf', head: '%PDF-1.4', w: 1240 });
  expect(info.pages).toBeGreaterThanOrEqual(2);
  await page.locator('#pagina-1').screenshot({ path: 'test-results/plano-pdf-pagina-1.png' });
});

test('M23: importar um plano juntando com o atual', async ({ page }) => {
  await abc(page);
  await importCore(page, /^Juntar ao plano atual/);
  await expect(page.getByRole('status')).toContainText(/^Juntado ao “.+”: Segunda \+2 exercícios; Sábado recebeu o treino \(1 exercício\)\.$/);
  await page.keyboard.press('Escape');
  const seg = page.getByRole('article', { name: 'Segunda' });
  await expect(seg.getByText('Prancha', { exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Sábado' }).getByText('Esteira', { exact: true })).toBeVisible();
});

test('Y37: segundo treino fixo no mesmo dia, oferecido no Início depois do primeiro', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Editar Segunda' }).click();
  const sheet = page.getByRole('dialog', { name: 'Segunda' });
  const select = sheet.getByRole('combobox', { name: /^Segundo treino no mesmo dia/ });
  const option = await select.locator('option').nth(1).textContent();
  await select.selectOption({ index: 1 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('article', { name: 'Segunda' }).getByText(`Depois, no mesmo dia: ${option}`)).toBeVisible();
  await page.waitForTimeout(400);

  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByText(`Depois, no mesmo dia: ${option}`)).toBeVisible();
  await page.getByRole('button', { name: 'Já treinei hoje, só marcar presença' }).click();
  await page.getByRole('button', { name: `Começar o segundo treino: ${option}` }).click();
  await expect(page.getByRole('button', { name: 'Opções do treino' })).toBeVisible();
});

test('M48: juntar ao treino um dia de outro plano', async ({ page }) => {
  await abc(page);
  await importCore(page, 'Como um plano novo (fica ativo)');
  // volta ao ABC; o Core fica como o outro plano
  await page.getByRole('button', { name: /^Usar “/ }).first().click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const before = await page.getByRole('article').count();
  await page.getByRole('button', { name: 'Opções do treino' }).click();
  await page.getByRole('button', { name: 'Trocar ou cancelar treino' }).click();
  await page.getByRole('button', { name: 'Juntar Segunda: Abdômen, do plano Core' }).click();
  await expect(page.getByRole('article')).toHaveCount(before + 2);
  await expect(page.getByRole('article', { name: 'Prancha' })).toBeVisible();
});
