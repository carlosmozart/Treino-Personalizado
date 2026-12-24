// KT10: a página pergunta ao Android onde está a base antes de abrir ou gravar os dados.
import { expect, test, type Page } from '@playwright/test';

type Describe = { base?: string; contract?: number; minContract?: number } | 'cai';
const fakeCore = (page: Page, answer: Describe) => page.addInitScript(a => {
  (globalThis as unknown as Record<string, unknown>).Capacitor = {
    isNativePlatform: () => true, getPlatform: () => 'android',
    Plugins: { NativeCore: { describe: async () => {
      if (a === 'cai') throw new Error('ponte fora do ar');
      return { minContract: 1, contract: 1, base: 'indexeddb', migration: 'none', revision: 0, features: ['rest-timer'], ...a };
    } } }
  };
}, answer);
const profile = (page: Page) => page.getByRole('button', { name: 'Perfil', exact: true });
const databases = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map(d => d.name));

test('base no Room: a tela antiga não abre, não grava e não oferece restaurar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await fakeCore(page, { base: 'room', migration: 'done' } as Describe);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Não foi possível abrir seus dados' })).toBeVisible();
  await expect(page.getByText('Não desinstale: isso apagaria os dados.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restaurar um backup' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salvar uma cópia dos dados' })).toHaveCount(0);
  expect(await databases(page)).not.toContain('treino-app');
  await page.screenshot({ path: 'test-results/nucleo-room.png' });
});

test('contrato incompatível para; ponte que falha sem nunca ter havido Room segue abrindo', async ({ page, context }) => {
  await fakeCore(page, { minContract: 2, contract: 2 });
  await page.goto('/');
  await expect(page.getByText(/contrato 1, o Android fala de 2 a 2/)).toBeVisible();
  const other = await context.newPage();
  await fakeCore(other, 'cai');
  await other.goto('/');
  await expect(profile(other)).toBeVisible();
});
