import { expect, test } from '@playwright/test';

test('APK de teste: o relatório junta o diário do Android, o roteiro e o que a pessoa contou', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    const now = Date.now();
    (globalThis as unknown as Record<string, unknown>).Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android',
      Plugins: { NativeCore: {
        describe: async () => ({ minContract: 1, contract: 1, base: 'indexeddb', migration: 'none', revision: 0, features: [] }),
        diagnostics: async () => ({
          device: { package: 'com.treinopersonalizado.app.novo', version: '3.43.0-novo', sdk: 35, model: 'Xiaomi Teste', fontScale: 1.3, notifications: true, exactAlarm: true, bootAt: now - 9e6, updatedAt: now, exits: [] },
          journal: { events: [{ at: now, text: 'fim do descanso pelo alarme exato: atrasou 120 ms' }], marks: { 'rest.end.locked': now } }
        })
      } }
    };
  });
  await page.goto('/');
  for (const tab of ['Plano', 'Treino', 'Progresso', 'Perfil']) { await page.getByRole('button', { name: tab, exact: true }).click(); await page.waitForTimeout(1500); }
  await page.getByRole('button', { name: 'Gerar relatório' }).click();
  const sheet = page.getByRole('dialog', { name: 'Relatório do app' });
  const text = sheet.getByRole('region', { name: 'Texto do relatório' });
  await expect(text).toContainText('Xiaomi Teste');
  await expect(text).toContainText('[Android] fim do descanso pelo alarme exato: atrasou 120 ms');
  await expect(text).toContainText(/\[feito [^\]]+\] Deixar um descanso acabar com a tela bloqueada/);
  await expect(text).toContainText(/\[(feito|parte: 4)[^\]]*\] Abrir as cinco abas com a fonte/);
  await expect(text).toContainText('nada passa da borda');
  await expect(text).not.toContainText('CORTES');
  await sheet.getByLabel('Aconteceu algo estranho? (opcional)').fill('o aviso não tocou');
  await expect(text).toContainText('O que a pessoa contou');
  await sheet.getByText(/^Roteiro de teste: \d+ de \d+ feitos$/).click();
  await expect(sheet.getByRole('listitem').filter({ hasText: 'Restaurar um backup' })).toBeVisible();
  expect(await sheet.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: 'test-results/relatorio-roteiro.png' });
});

test('Gerar relatório: mostra o texto inteiro, tira os treinos quando a pessoa pede e salva o arquivo', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Gerar relatório' }).click();
  const sheet = page.getByRole('dialog', { name: 'Relatório do app' });
  const text = sheet.getByRole('region', { name: 'Texto do relatório' });
  await expect(text).toContainText('Conferência: tudo certo');
  await expect(text).toContainText('O backup abre de volta');
  await expect(text).toContainText('O que o app vai sugerir');
  await expect(text).toContainText('app aberto');
  await page.screenshot({ path: 'test-results/relatorio.png' });
  await expect(sheet.getByText(/^Roteiro de teste/).and(sheet.locator('summary'))).toHaveCount(0); // só no APK de teste
  await sheet.getByLabel('Incluir treinos, cargas e plano').click();
  await expect(text).not.toContainText('O que o app vai sugerir');
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Salvar arquivo' }).click();
  expect((await download).suggestedFilename()).toMatch(/^vigor-relatorio-\d{4}-\d{2}-\d{2}\.txt$/);
  await expect(sheet.getByText('Relatório salvo.')).toBeVisible();
  expect(errors).toEqual([]);
});
