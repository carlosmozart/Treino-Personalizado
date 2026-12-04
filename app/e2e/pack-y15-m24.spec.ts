import { expect, test, type Page } from '@playwright/test';

const STRONG = [
  'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE',
  '2026-11-10 18:30:00,"Treino A",1h 5m,"Bench Press (Barbell)",1,80,8,0,0,"","",',
  '2026-11-10 18:30:00,"Treino A",1h 5m,"Bench Press (Barbell)",2,80,7,0,0,"","",',
  '2026-11-10 18:30:00,"Treino A",1h 5m,"Cable Woodchopper",1,20,12,0,0,"","",',
  '2026-11-12 07:00:00,"Treino B",45m,"Squat (Barbell)",1,100,5,0,0,"","",'
].join('\n');

/** Põe um arquivo de texto no campo de arquivo (criado no próprio navegador). */
async function pickText(page: Page, label: string, text: string, name: string) {
  await page.evaluate(({ label, text, name }) => {
    const input = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
    const dt = new DataTransfer();
    dt.items.add(new File([text], name, { type: 'text/csv' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, { label, text, name });
}

test('M24: importar do Strong com prévia, e importar de novo não duplica', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 10, 20, 10));
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Importar treinos do Strong ou do Hevy' }).click();
  const sheet = page.getByRole('dialog', { name: 'Importar de outro app' });

  await pickText(page, 'Arquivo CSV do Strong ou do Hevy', STRONG, 'strong.csv');
  const preview = sheet.getByRole('region', { name: 'Prévia da importação' });
  await expect(preview).toContainText('Strong: 2 treinos, de 10 nov a 12 nov');
  await expect(preview).toContainText('2 exercícios reconhecidos');
  await expect(preview).toContainText('Cable Woodchopper');
  await preview.getByRole('button', { name: 'Importar 2 treinos' }).click();
  await expect(sheet.getByRole('status')).toHaveText('2 treinos importados.');

  await pickText(page, 'Arquivo CSV do Strong ou do Hevy', STRONG, 'strong.csv');
  await sheet.getByRole('button', { name: 'Importar 2 treinos' }).click();
  await expect(sheet.getByRole('status')).toHaveText('0 treinos importados; 2 já estavam aqui.');
  await sheet.getByRole('button', { name: 'Fechar' }).click();

  // os treinos estão no histórico, com o nome da biblioteca
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await expect(page.getByText('Treino A', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Treino B', { exact: false }).first()).toBeVisible();

  // arquivo errado
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Importar treinos do Strong ou do Hevy' }).click();
  await pickText(page, 'Arquivo CSV do Strong ou do Hevy', 'nome,idade\nAna,30', 'outro.csv');
  await expect(page.getByRole('dialog', { name: 'Importar de outro app' }).getByRole('status')).toContainText('não parece um CSV de treinos');
  expect(errors).toEqual([]);
});

async function shake(page: Page) {
  await page.evaluate(async () => {
    for (const x of [0, 22, -22, 22, -22]) {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x, y: 9.8, z: 0 } }));
      await new Promise(r => setTimeout(r, 60));
    }
  });
}

test('Y15: sacudir o celular no Natal vira um globo de neve, e dá para desligar', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 8, 19));
  await page.goto('/');
  await expect(page.getByTestId('natal')).toBeVisible();
  await shake(page);
  await expect(page.getByTestId('globo-de-neve')).toBeVisible();
  await page.screenshot({ path: 'test-results/globo-de-neve.png' });

  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('switch', { name: /^Sacudir o celular faz nevar/ }).uncheck();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByTestId('globo-de-neve')).toHaveCount(0, { timeout: 9000 });
  await shake(page);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('globo-de-neve')).toHaveCount(0);
});
