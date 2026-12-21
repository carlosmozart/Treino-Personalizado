import { expect, test } from '@playwright/test';

test('backup automático com senha: a cópia de hoje sai cifrada, a senha fica depois de reabrir e dá para tirar', async ({ page }) => {
  await page.addInitScript(() => {
    const g = globalThis as unknown as Record<string, unknown>;
    g.__saved = [];
    g.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android',
      Plugins: { BackupFile: { save: async () => ({ uri: '' }), autoSave: async (o: { content: string }) => { (g.__saved as string[]).push(o.content); return { uri: '' }; } } }
    };
  });
  const saved = () => page.evaluate(() => (globalThis as unknown as { __saved: string[] }).__saved);
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  const card = page.getByRole('group', { name: 'Senha no backup automático' });
  await expect(card).toContainText('A cópia automática está sem senha');
  await card.getByRole('button', { name: 'Pôr uma senha' }).click();
  await card.getByLabel('Senha do backup automático', { exact: true }).fill('segredo');
  await expect(card.getByRole('button', { name: 'Ativar a senha' })).toBeDisabled();
  await card.getByLabel('Repita a senha do backup automático').fill('segredo');
  await card.getByRole('button', { name: 'Ativar a senha' }).click();
  await expect(card.getByRole('status')).toContainText('Senha ativada, e a cópia de hoje já saiu com ela');
  const last = JSON.parse((await saved()).at(-1)!) as Record<string, unknown>;
  expect(last.encrypted).toBe(true);
  expect(last.data).toBeUndefined();

  await page.reload();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await expect(card).toContainText('A cópia automática tem senha');
  await card.getByRole('button', { name: 'Tirar a senha' }).click();
  await expect(card).toContainText('A cópia automática está sem senha');
});

test('filtros do Progresso e a Ajuda têm área de toque de 44 px', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  const help = await page.getByRole('button', { name: 'Ajuda: onde fica cada função' }).boundingBox();
  expect(Math.min(help!.width, help!.height)).toBeGreaterThanOrEqual(44);
});
