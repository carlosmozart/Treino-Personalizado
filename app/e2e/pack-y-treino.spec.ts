import { expect, test, type Page } from '@playwright/test';

async function abc(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 18)); // segunda: treino A
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
}

test('Y33 e Y34: pausa antes do parceiro do superset e última série até a falha', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await abc(page);
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  const day = page.getByRole('article', { name: 'Segunda' });
  await day.getByText('Supino Reto (Barra)', { exact: true }).click();
  await day.getByRole('button', { name: 'Superset com o próximo exercício' }).click();
  await day.getByRole('group', { name: 'Pausa antes do próximo do superset' }).getByRole('button', { name: '30 s' }).click();
  await day.getByRole('combobox', { name: 'Séries até a falha de Supino Reto (Barra)' }).selectOption('last');
  await expect(day.getByText(/última até a falha.*superset 1\/2, pausa 30 s/)).toBeVisible();
  await page.screenshot({ path: 'test-results/superset-pausa-falha.png', fullPage: true });

  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  await expect(card.getByText('Última série até a falha: anote quantas repetições saíram.')).toBeVisible();
  const last = await card.getByRole('button', { name: /^Série \d+: opções/ }).count();
  await expect(card.getByRole('button', { name: `Série ${last}: opções, até a falha` })).toBeVisible();

  // a primeira série do supino: pausa de 30 s, e o aviso já fala do parceiro
  await card.getByRole('button', { name: 'Série 1 feita' }).click();
  const timer = page.getByRole('timer', { name: 'Descanso' });
  await expect(timer).toBeVisible();
  await expect(timer).toContainText(/0:(30|29|28)/);
  expect(errors).toEqual([]);
});

test('Y7: rampa do aquecimento escolhida no Perfil', async ({ page }) => {
  await abc(page);
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Carga e progressão/ }).click();
  await expect(page.getByRole('button', { name: /^Rampa do aquecimento/ })).toHaveCount(0);
  await page.getByRole('switch', { name: /^Aquecimento automático/ }).check();
  await page.getByRole('button', { name: /^Rampa do aquecimento: 40% × 8, 60% × 5, 80% × 3/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Rampa do aquecimento' });
  await sheet.getByRole('textbox', { name: 'Porcentagem do passo 1' }).fill('50');
  await sheet.getByRole('textbox', { name: 'Repetições do passo 1' }).fill('6');
  await sheet.getByRole('button', { name: 'Tirar o passo 3' }).click();
  await expect(sheet.getByText('Fica: 50% × 6, 60% × 5')).toBeVisible();
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('button', { name: /^Rampa do aquecimento: 50% × 6, 60% × 5\. Mudar/ })).toBeVisible();

  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  const day = page.getByRole('article', { name: 'Segunda' });
  await day.getByText('Supino Reto (Barra)', { exact: true }).click();
  await day.getByRole('textbox', { name: 'Carga (kg) de Supino Reto (Barra)' }).fill('60');
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  // barra × 10, 50% de 60 = 30 × 6, 60% = 36, arredondado para 35 × 5
  await expect(card.getByRole('button', { name: /\(aquecimento\): opções/ })).toHaveCount(3);
  await expect(card.getByRole('textbox', { name: 'Carga da série 2' })).toHaveValue('30');
  await expect(card.getByRole('textbox', { name: 'Reps da série 2' })).toHaveValue('6');
  await expect(card.getByRole('textbox', { name: 'Carga da série 3' })).toHaveValue('35');
});

test('Y35: imagem com todas as séries do treino', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shared?: File[] };
    Object.assign(navigator, {
      canShare: (d: { files?: File[] }) => !!d.files?.length,
      share: async (d: { files: File[] }) => { w.shared = d.files; }
    });
  });
  await abc(page);
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const first = page.getByRole('article').first();
  await first.getByRole('textbox', { name: 'Carga da série 1' }).fill('42,5');
  await first.getByRole('button', { name: /^Opções de / }).click();
  await page.getByRole('button', { name: 'Marcar todas as séries' }).click();
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  await page.getByRole('button', { name: 'Imagem com todas as séries' }).click();
  await expect(page.getByRole('button', { name: 'Imagem com todas as séries' })).toBeEnabled();
  const file = await page.evaluate(async () => {
    const f = (window as unknown as { shared?: File[] }).shared?.[0];
    if (!f) return null;
    const bitmap = await createImageBitmap(f);
    const img = document.createElement('img');
    img.src = URL.createObjectURL(f);
    img.style.cssText = 'position:fixed;inset:0;z-index:9999;width:100%;height:auto;background:#000';
    document.body.append(img);
    return { name: f.name, type: f.type, width: bitmap.width, height: bitmap.height };
  });
  expect(file).toMatchObject({ name: 'treino-2026-11-30-series.png', type: 'image/png', width: 1080 });
  expect(file!.height).toBeGreaterThanOrEqual(1080);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/imagem-todas-as-series.png' });
});
