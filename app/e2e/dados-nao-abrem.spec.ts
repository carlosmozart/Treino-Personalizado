import { expect, test, type Page } from '@playwright/test';

/** Lê ou grava direto no banco do app, por fora dele. */
const db = (page: Page, key: string, value?: unknown) => page.evaluate(([k, v]) => new Promise<unknown>((ok, no) => {
  const open = indexedDB.open('treino-app');
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('data', v === undefined ? 'readonly' : 'readwrite');
    const request = v === undefined ? tx.objectStore('data').get(k as string) : tx.objectStore('data').put(v, k as string);
    tx.oncomplete = () => { open.result.close(); ok(v === undefined ? request.result : null); };
    tx.onerror = () => no(tx.error);
  };
}), [key, value] as const);

test('dados que não abrem: tentar de novo, salvar uma cópia e restaurar um backup', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Perfil', exact: true })).toBeVisible();
  await expect.poll(() => db(page, 'app')).toBeTruthy();
  const good = await db(page, 'app') as Record<string, unknown>;
  await db(page, 'app', { ...good, schemaVersion: 99 });
  await page.reload();

  const title = page.getByRole('heading', { name: 'Não foi possível abrir seus dados' });
  await expect(title).toBeVisible();
  await expect(page.getByText('Atualize o app para abrir.')).toBeVisible();
  await expect(page.getByText('Nova versão em construção')).toHaveCount(0);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Salvar uma cópia dos dados' }).click();
  const chunks: string[] = [];
  const stream = await (await download).createReadStream();
  stream.setEncoding('utf8');
  for await (const chunk of stream) chunks.push(String(chunk));
  const copy = JSON.parse(chunks.join('')) as { data: { schemaVersion: number } };
  expect(copy.data.schemaVersion).toBe(99);
  await expect(page.getByText(/^Cópia salva/)).toBeVisible();

  // restaurar pede confirmação, usa o backup e guarda o que não abria
  const backup = JSON.stringify({ app: 'treino-personalizado', backupVersion: 3, appVersion: '3.43.0', exportedAt: '2026-12-20T10:00:00.000Z', data: good });
  await page.getByLabel('Arquivo de backup').evaluate((input: HTMLInputElement, text) => {
    const files = new DataTransfer();
    files.items.add(new File([text], 'treino-backup.json', { type: 'application/json' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, backup);
  await expect(title).toBeVisible();
  await page.getByRole('button', { name: 'Usar o backup' }).click();
  await expect(title).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Perfil', exact: true })).toBeVisible();
  expect(await db(page, 'unreadable')).toMatchObject({ data: { schemaVersion: 99 } });

  // e "Tentar de novo" abre quando o problema passou
  await expect.poll(async () => (await db(page, 'app') as { schemaVersion: number }).schemaVersion).toBe(1);
  const restored = await db(page, 'app');
  await db(page, 'app', { ...good, schemaVersion: 99 });
  await page.reload();
  await expect(title).toBeVisible();
  await db(page, 'app', restored);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(title).toHaveCount(0);
});

test('nada passa da borda com o texto maior numa tela estreita', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
  const over = await page.getByRole('button', { name: 'Registrar peso' }).evaluate(b => b.getBoundingClientRect().right - b.closest('section')!.getBoundingClientRect().right);
  expect(over).toBeLessThan(0);
});
