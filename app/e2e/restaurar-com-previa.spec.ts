import { expect, test, type Page } from '@playwright/test';
import v3 from '../src/domain/fixtures/backup-v3.json' with { type: 'json' };

const V3 = JSON.stringify(v3);
const choose = (page: Page, text: string) => page.getByLabel('Arquivo de backup').evaluate((input: HTMLInputElement, content) => {
  const files = new DataTransfer();
  files.items.add(new File([content], 'treino-backup.json', { type: 'application/json' }));
  input.files = files.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}, text);

async function openProfile(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
}

test('restaurar mostra a prévia, confirma o que se perde e deixa voltar, com o treino aberto intacto', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar PPL do app original' }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  await page.getByRole('article').first().getByRole('button', { name: 'Série 1 feita' }).click();
  await page.getByRole('button', { name: 'Pular' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Ana');

  await choose(page, V3);
  const sheet = page.getByRole('dialog', { name: 'Restaurar backup' });
  await expect(sheet).toContainText('2 treinos, 1 plano, de 15 dez 2026 a 17 dez 2026');
  await expect(sheet).toContainText('na versão 3.43.0');
  await expect(sheet).toContainText('Há um treino em andamento. Ele continua aberto');
  await expect(sheet).toContainText('Entram 2 treinos, 1 plano e');
  await page.screenshot({ path: 'test-results/restaurar-previa.png' });
  await sheet.getByRole('button', { name: /Substituir tudo pelo backup/ }).click();
  await expect(sheet.getByRole('group', { name: 'Confirmar a substituição' })).toContainText('1 plano');
  await page.screenshot({ path: 'test-results/restaurar-confirmar.png' });
  await sheet.getByRole('button', { name: 'Substituir', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pessoa Fictícia', level: 1 })).toBeVisible();

  // o treino aberto continua, com a série feita
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();
  await expect(page.getByText(/1\/\d+ séries/).first()).toBeVisible();

  // a volta sobrevive a fechar o app
  await openProfile(page);
  const before = page.getByRole('group', { name: 'Dados de antes da restauração' });
  await before.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/restaurar-voltar.png' });
  await before.getByRole('button', { name: 'Voltar a eles' }).click();
  await expect(page.getByRole('heading', { name: 'Ana', level: 1 })).toBeVisible();
  await before.getByRole('button', { name: 'Apagar' }).click();
  await expect(before).toHaveCount(0);
});

test('arquivo com um dia incompleto é recusado e diz onde, sem mudar nada', async ({ page }) => {
  await openProfile(page);
  await page.getByRole('textbox', { name: 'Nome' }).fill('Ana');
  const bad = JSON.parse(V3) as { data: { plans: { p1: { days: Record<string, unknown> } } } };
  bad.data.plans.p1.days.QUA = {};
  await choose(page, JSON.stringify(bad));
  await expect(page.getByRole('status').filter({ hasText: 'QUA' })).toContainText('Nada foi alterado.');
  await expect(page.getByRole('dialog', { name: 'Restaurar backup' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Ana', level: 1 })).toBeVisible();
});

test('a cópia automática que falha aparece no Perfil, com o motivo', async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as unknown as Record<string, unknown>).Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android',
      Plugins: { BackupFile: { autoInfo: async () => ({ supported: true }), save: async () => ({ uri: '' }), autoSave: async () => { throw new Error('O aparelho está sem espaço para a cópia.'); } } }
    };
  });
  await openProfile(page);
  await page.getByRole('button', { name: 'Registrar peso' }).click();
  await page.getByRole('textbox', { name: /^Peso .* em kg$/ }).fill('80');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('group', { name: 'Onde ficam seus dados' })).toContainText('falhou (O aparelho está sem espaço para a cópia.)', { timeout: 10_000 });
});
