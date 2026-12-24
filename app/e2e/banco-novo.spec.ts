// KT13: a troca de base com o app inteiro. O Android é o de memória dos testes, do lado de fora da página:
// continua de pé quando ela recarrega, como o banco de verdade.
import { expect, test, type Page } from '@playwright/test';
import { memoryCopy } from '../src/storage/testing-native';

async function android(page: Page) {
  const native = memoryCopy(), copies: string[] = [];
  await page.exposeFunction('baseDescribe', () => native.describe());
  await page.exposeFunction('baseCall', async (method: string, input: string) => JSON.stringify(await native.bridge.call(method, JSON.parse(input) as object) ?? null));
  await page.exposeFunction('baseCopy', (name: string) => { copies.push(name); });
  await page.addInitScript(() => {
    const out = globalThis as unknown as Record<string, (...a: unknown[]) => Promise<unknown>> & { Capacitor: unknown };
    out.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android',
      Plugins: {
        NativeCore: {
          describe: () => out.baseDescribe!(),
          data: async (o: { method: string; input: string }) => ({ value: await out.baseCall!(o.method, o.input) }),
          diagnostics: async () => ({ device: { package: 'com.treinopersonalizado.app.novo', version: '3.43.0' }, journal: { events: [], marks: {} } })
        },
        BackupFile: { autoSave: async (o: { fileName: string }) => { await out.baseCopy!(o.fileName); return {}; }, listCopies: async () => ({ copies: [] }) }
      }
    };
  });
  return { native, copies };
}
const profile = (page: Page) => page.getByRole('button', { name: 'Perfil', exact: true });
const idbData = (page: Page) => page.evaluate(() => new Promise<unknown>((ok, no) => {
  const open = indexedDB.open('treino-app');
  open.onerror = () => no(open.error);
  open.onsuccess = () => { const r = open.result.transaction('data').objectStore('data').get('app'); r.onsuccess = () => { open.result.close(); ok(r.result); }; };
}));

async function switchBase(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
  await profile(page).click();
  const card = page.getByRole('group', { name: 'Banco de dados novo' });
  await card.getByRole('button', { name: 'Usar o banco novo' }).click();
  await expect(card.getByText('não dá para voltar ao banco antigo')).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/banco-novo.png' });
  await card.getByRole('button', { name: 'Passar agora' }).click();
  await expect(profile(page)).toBeVisible();
  await profile(page).click();
  await expect(card.getByText('Em uso.')).toBeVisible();
}

test('a pessoa passa para o banco novo, treina, reabre e o histórico está lá', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const { native, copies } = await android(page);
  await switchBase(page);
  expect(copies.length).toBeGreaterThan(0);
  const old = await idbData(page);
  const revision = native.current()!.db.world().revision;

  // o treino aberto e a série marcada vão para o banco novo, e sobrevivem a fechar o app
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  await page.getByRole('article').first().getByRole('button', { name: 'Série 1 feita' }).click();
  await page.getByRole('button', { name: 'Pular' }).click();
  await expect.poll(() => native.current()!.db.world().revision).toBeGreaterThan(revision);
  await expect.poll(() => JSON.stringify(native.current()!.db.world().draft)).toContain('"done":true');
  await page.reload();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await expect(page.getByText(/1\/\d+ séries/)).toBeVisible();
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  await expect.poll(() => native.current()!.db.world().tables.get('workouts')?.length).toBe(1);
  expect(native.current()!.db.world().draft).toBeNull();
  await page.reload();
  await expect(profile(page)).toBeVisible();
  expect(await idbData(page), 'o banco antigo não muda mais').toEqual(old);

  await profile(page).click();
  await page.getByRole('button', { name: 'Gerar relatório' }).click();
  const text = page.getByRole('region', { name: 'Texto do relatório' });
  await expect(text).toContainText('[ok] Banco novo em uso, igual ao que está na tela');
  await expect(text).toContainText('== Troca para o banco novo');
  await expect(text).not.toContainText('Ensaio do banco novo');
});

test('banco novo danificado: oferece recuperar por um backup e nunca abre o antigo', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { native } = await android(page);
  await switchBase(page);
  const data = await idbData(page);
  native.base.broken = true;
  await page.reload();
  const title = page.getByRole('heading', { name: 'Não foi possível abrir seus dados' });
  await expect(title).toBeVisible();
  await page.getByLabel('Arquivo de backup').evaluate((input: HTMLInputElement, text) => {
    const files = new DataTransfer();
    files.items.add(new File([text], 'treino-backup.json', { type: 'application/json' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, JSON.stringify({ app: 'treino-personalizado', backupVersion: 3, appVersion: '3.43.0', exportedAt: '2026-12-20T10:00:00.000Z', data }));
  await expect(page.getByText('As fotos voltam às do dia da troca de banco.')).toBeVisible();
  await page.screenshot({ path: 'test-results/banco-novo-falha.png', fullPage: true });
  await page.getByRole('button', { name: 'Usar o backup' }).click();
  await expect(title).toHaveCount(0);
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await expect(page.getByText('ABC 3×').first()).toBeVisible();
  expect(native.base).toMatchObject({ active: true, broken: false });
});
