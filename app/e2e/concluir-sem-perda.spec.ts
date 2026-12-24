import { expect, test, type Page } from '@playwright/test';

// KT01: o banco falha de verdade (a escrita dos dados é recusada) no Chromium, com transação real.
async function failWrites(page: Page, on: boolean) {
  await page.evaluate(fail => {
    const w = window as unknown as { realPut?: IDBObjectStore['put'] };
    w.realPut ??= IDBObjectStore.prototype.put;
    const real = w.realPut;
    IDBObjectStore.prototype.put = fail
      ? function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        if (key === 'app') throw new DOMException('Sem espaço', 'QuotaExceededError');
        return real.call(this, value, key);
      }
      : real;
  }, on);
}

const stored = (page: Page) => page.evaluate(() => new Promise<{ workouts: number; session: boolean }>((resolve, reject) => {
  const open = indexedDB.open('treino-app');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const store = open.result.transaction('data').objectStore('data');
    const data = store.get('app'), session = store.get('session');
    session.onsuccess = () => { open.result.close(); resolve({ workouts: data.result.workouts.length, session: !!session.result }); };
  };
}));

async function startAndMark(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar PPL do app original' }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  await page.getByRole('article').first().getByRole('button', { name: 'Série 1 feita' }).click();
  await page.getByRole('button', { name: 'Pular' }).click();
  await expect.poll(async () => (await stored(page)).session).toBe(true);
}

test('concluir com o banco falhando: o treino continua aberto, sobrevive a reabrir e salva uma vez só', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 10, 16, 18) });
  await startAndMark(page);
  await page.clock.runFor(1000);
  await failWrites(page, true);
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  const sheet = page.getByRole('dialog', { name: 'Concluir treino' });
  await expect(sheet.getByRole('alert')).toContainText('O treino ainda não foi salvo');
  await expect(sheet.getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
  await page.screenshot({ path: 'test-results/concluir-falhou.png' });
  expect(await stored(page)).toEqual({ workouts: 0, session: true });

  // fechar e reabrir o app: a série marcada continua lá
  await page.reload();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await expect(page.getByText(/1\/\d+ séries/)).toBeVisible();

  // falha outra vez, o espaço volta e a nova tentativa salva
  await failWrites(page, true);
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  await expect(sheet.getByRole('alert')).toBeVisible();
  await failWrites(page, false);
  await sheet.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(sheet).toHaveCount(0);
  expect(await stored(page)).toEqual({ workouts: 1, session: false });
  await page.reload();
  expect(await stored(page)).toEqual({ workouts: 1, session: false });
});

test('treino esquecido: se o banco falha, avisa, tenta de novo sozinho e salva', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 10, 16, 18) });
  await startAndMark(page);
  await page.clock.runFor(1000);
  await failWrites(page, true);
  await page.clock.fastForward('51:00');
  await page.clock.runFor(6000);
  const sheet = page.getByRole('dialog', { name: 'Ainda treinando?' });
  await expect(sheet.getByRole('alert')).toContainText('O treino ainda não foi salvo');
  expect(await stored(page)).toEqual({ workouts: 0, session: true });

  await failWrites(page, false);
  await page.clock.runFor(31_000);
  await expect.poll(() => stored(page)).toEqual({ workouts: 1, session: false });
  await expect(sheet).toHaveCount(0);
});
