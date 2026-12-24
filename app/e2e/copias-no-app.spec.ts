import { expect, test, type Page } from '@playwright/test';

/** O plugin do Android, com as cópias do app guardadas no localStorage para sobreviver a reabrir. */
const fakeAndroid = (page: Page) => page.addInitScript(() => {
  const all = () => JSON.parse(localStorage.getItem('teste-copias') ?? '{}') as Record<string, string>;
  const places: string[] = [];
  Object.assign(globalThis, { __places: places, Capacitor: {
    isNativePlatform: () => true, getPlatform: () => 'android',
    Plugins: { BackupFile: {
      autoInfo: async () => ({ downloads: true }), save: async () => ({ uri: '' }),
      autoSave: async (o: { fileName: string; content: string; place: string }) => {
        places.push(o.place);
        if (o.place === 'app') localStorage.setItem('teste-copias', JSON.stringify({ ...all(), [o.fileName]: o.content }));
      },
      listCopies: async () => ({ copies: Object.keys(all()).sort().reverse().map(name => ({ name })) }),
      readCopy: async (o: { name: string }) => ({ content: all()[o.name] })
    } }
  } });
});
const places = (page: Page) => page.evaluate(() => (globalThis as unknown as { __places: string[] }).__places);

async function weigh(page: Page, kg: string) {
  await page.getByRole('button', { name: 'Registrar peso' }).click();
  await page.getByRole('textbox', { name: /^Peso .* em kg$/ }).fill(kg);
  await page.getByRole('button', { name: 'Salvar' }).click();
}

test('sem senha a cópia fica no app e dá para restaurar dela; com senha vai para Downloads', async ({ page }) => {
  await fakeAndroid(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Ana');
  await weigh(page, '80');
  const copies = page.getByRole('group', { name: 'Cópias guardadas no app' });
  await expect(copies).toContainText('1 cópia guardada no app', { timeout: 10_000 });
  expect(await places(page)).toEqual(['app']);
  await expect(page.getByRole('group', { name: 'Onde ficam seus dados' })).toContainText('some se o app for desinstalado');
  await copies.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/copias-no-app.png' });

  await page.getByRole('textbox', { name: 'Nome' }).fill('Outra');
  await copies.getByRole('button', { name: /A mais nova/ }).click();
  await copies.getByRole('button', { name: /^Restaurar a cópia de/ }).click();
  await page.getByRole('button', { name: /Substituir tudo pelo backup/ }).click();
  await expect(page.getByRole('heading', { name: 'Ana', level: 1 })).toBeVisible();

  const password = page.getByRole('group', { name: 'Senha no backup automático' });
  await password.getByRole('button', { name: 'Pôr uma senha' }).click();
  await password.getByLabel('Senha do backup automático', { exact: true }).fill('segredo');
  await password.getByLabel('Repita a senha do backup automático').fill('segredo');
  await password.getByRole('button', { name: 'Ativar a senha' }).click();
  await expect(password).toContainText('Ela vai para Downloads/TreinoPersonalizado');
  expect((await places(page)).at(-1)).toBe('downloads');
});

test('dados que não abrem: a cópia guardada no app resolve', async ({ page }) => {
  await fakeAndroid(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Ana');
  await weigh(page, '80');
  await expect(page.getByRole('group', { name: 'Cópias guardadas no app' })).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => new Promise<void>(ok => {
    const open = indexedDB.open('treino-app');
    open.onsuccess = () => {
      const tx = open.result.transaction('data', 'readwrite');
      tx.objectStore('data').put({ schemaVersion: 99 }, 'app');
      tx.oncomplete = () => { open.result.close(); ok(); };
    };
  }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Não foi possível abrir seus dados' })).toBeVisible();
  await page.getByRole('button', { name: /A mais nova/ }).click();
  await page.getByRole('button', { name: /^Restaurar a cópia de/ }).click();
  await page.getByRole('button', { name: 'Usar o backup' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ana', level: 1 })).toBeVisible();
});

test('quem já treina é avisado uma vez de que a cópia fica no app', async ({ page }) => {
  await fakeAndroid(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar PPL do app original' }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  await page.getByRole('article').first().getByRole('button', { name: 'Série 1 feita' }).click();
  await page.getByRole('button', { name: 'Pular' }).click();
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  await page.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const notice = page.getByRole('region', { name: 'Cópia automática no app' });
  await notice.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/aviso-copia-no-app.png' });
  await notice.getByRole('button', { name: 'Entendi' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Faça um backup' })).toBeVisible();
});
