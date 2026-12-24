import { expect, test, type Page } from '@playwright/test';

/** KT04: nem o modelo nem o plano de outra pessoa trazem carga que a pessoa não escolheu. */
async function pickTemplate(page: Page, name: string) {
  await page.clock.setFixedTime(new Date(2026, 10, 30, 18)); // segunda
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: `Usar ${name}` }).click();
}

const planFile = (extra: object, exercise: object) => JSON.stringify({
  kind: 'treino-personalizado/plano', version: 1, ...extra,
  plan: { name: 'Da Ana', description: '', trainingTime: '', days: { SEG: { name: 'Força', focus: '', exercises: [{ name: 'Supino Reto (Barra)', mode: 'reps', sets: 3, reps: 5, weight: 0, ...exercise }] } } }
});

async function importText(page: Page, text: string) {
  await page.getByLabel('Arquivo do plano').evaluate((el, body) => {
    const files = new DataTransfer();
    files.items.add(new File([body], 'plano.json', { type: 'application/json' }));
    (el as HTMLInputElement).files = files.files;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, text);
}

test('C4: o PPL do app original abre o primeiro treino sem carga', async ({ page }) => {
  await pickTemplate(page, 'PPL do app original');
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Declinado (Máquina)' });
  await expect(card.getByRole('textbox', { name: 'Carga da série 1' })).toHaveValue('0');
});

test('C2: plano sem cargas de outra pessoa pede a TM, e a pilha só entra se a pessoa marcar', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await pickTemplate(page, 'ABC 3×');
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Planos', exact: true }).click();
  await importText(page, planFile({}, { tm: 100, tmSince: '2026-09-01', stack: [10, 20, 30] }));
  const sheet = page.getByRole('dialog', { name: 'Importar plano' });
  await expect(sheet.getByText(/o arquivo não traz a carga máxima de treino/)).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: /Usar os pesos das máquinas de quem mandou/ })).not.toBeChecked();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/importar-plano.png' });
  await sheet.getByRole('button', { name: 'Como um plano novo (fica ativo)' }).click();
  await page.keyboard.press('Escape');

  const day = page.getByRole('article', { name: 'Segunda' });
  await expect(day.getByText(/5\/3\/1 · falta a sua TM/)).toBeVisible();
  await expect(day.getByText(/pilha/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  const card = page.getByRole('article', { name: 'Supino Reto (Barra)' });
  await expect(card.getByText(/defina a sua carga máxima de treino/)).toBeVisible();
  for (const n of [1, 2, 3]) await expect(card.getByRole('textbox', { name: `Carga da série ${n}` })).toHaveValue('0');
  await page.getByRole('button', { name: 'Opções do treino' }).click();
  await page.getByRole('button', { name: 'Trocar ou cancelar treino' }).click();
  await page.getByRole('button', { name: 'Cancelar treino', exact: true }).click();

  // a pessoa diz a TM dela: aí sim as séries do ciclo
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await day.getByText('Supino Reto (Barra)', { exact: true }).click();
  await day.getByRole('textbox', { name: 'Carga máxima de treino de Supino Reto (Barra)' }).fill('60');
  await expect(day.getByText('Hoje: 40 × 5 · 45 × 5 · 50 × 5+')).toBeVisible();
  expect(errors).toEqual([]);
});

test('compartilhar: cargas e textos começam fora, e dá para ler os textos antes', async ({ page }) => {
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (o: Blob | MediaSource) => { (window as unknown as { lastBlob: unknown }).lastBlob = o; return create(o); };
  });
  await pickTemplate(page, 'ABC 3×');
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Planos', exact: true }).click();
  await importText(page, planFile({ loads: true }, { weight: 72.5, tip: 'cuidado com o ombro' }));
  const incoming = page.getByRole('dialog', { name: 'Importar plano' });
  await expect(incoming.getByText(/cargas de quem mandou/)).toBeVisible();
  await incoming.getByRole('button', { name: 'Como um plano novo (fica ativo)' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Planos', exact: true }).click();
  await page.getByRole('button', { name: 'Compartilhar este plano (arquivo)' }).click();
  const sheet = page.getByRole('dialog', { name: 'Compartilhar o plano' });
  await sheet.getByText(/^Ler os textos antes/).click();
  await expect(sheet.getByText('Supino Reto (Barra): cuidado com o ombro')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/compartilhar-plano.png' });
  const save = async () => {
    await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Salvar o arquivo do plano' }).click()]);
    return page.evaluate(() => (window as unknown as { lastBlob: Blob }).lastBlob.text());
  };
  expect(await save()).not.toMatch(/72\.5|ombro/);
  await sheet.getByRole('checkbox', { name: /^Incluir as cargas/ }).check();
  await sheet.getByRole('checkbox', { name: /^Incluir as observações/ }).check();
  expect(await save()).toMatch(/72\.5[\s\S]*ombro/);
});
