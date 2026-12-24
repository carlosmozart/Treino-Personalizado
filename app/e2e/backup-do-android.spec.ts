import { expect, test } from '@playwright/test';

test('o app pergunta antes de o Android guardar uma cópia na conta Google, e a resposta muda no Perfil', async ({ page }) => {
  await page.addInitScript(() => {
    const KEY = 'teste-resposta';
    (globalThis as unknown as Record<string, unknown>).Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android',
      Plugins: {
        BackupFile: { autoSave: async () => ({ uri: '' }) },
        SystemBackup: {
          get: async () => ({ answered: localStorage.getItem(KEY) !== null, allowed: localStorage.getItem(KEY) === 'true' }),
          set: async ({ allowed }: { allowed: boolean }) => { localStorage.setItem(KEY, String(allowed)); }
        }
      }
    };
  });
  await page.goto('/');
  const ask = page.getByRole('region', { name: 'Backup na conta Google' });
  await expect(page.getByRole('heading', { name: 'Comece pelo seu plano' })).toBeVisible();
  await expect(ask).toBeHidden(); // sem treino ainda, não há o que guardar

  await page.evaluate(() => new Promise<void>(ok => {
    const open = indexedDB.open('treino-app');
    open.onsuccess = () => {
      const t = open.result.transaction('data', 'readwrite');
      const store = t.objectStore('data');
      const get = store.get('app');
      get.onsuccess = () => {
        const at = new Date().toISOString();
        const data = get.result as { workouts: unknown[]; meta: Record<string, unknown> };
        data.meta.lastSeenVersion = '99.0.0'; // sem a janela de Novidades na frente
        data.workouts = [{ id: 'w1', date: at.slice(0, 10), dayKey: 'SEG', title: 'A', startedAt: at, finishedAt: at, durationMin: 40, entries: [{ key: 'supino reto (barra)', name: 'Supino Reto (Barra)', sets: [{ reps: 10, weight: 30, kind: 'work' }] }] }];
        store.put(data, 'app');
      };
      t.oncomplete = () => { open.result.close(); ok(); };
    };
  }));
  await page.reload();
  await expect(ask).toContainText('Sem o seu sim, nada é enviado');
  await ask.getByRole('button', { name: 'Não guardar' }).click();
  await expect(ask).toBeHidden();

  await page.reload();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  const where = page.getByRole('group', { name: 'Onde ficam seus dados' });
  await expect(where).toContainText('Nada vai para a internet');
  const toggle = page.getByRole('switch', { name: 'Cópia na conta Google' });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(where).toContainText('na cópia que o Android guarda na sua conta Google');
});
