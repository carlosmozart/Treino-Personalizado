import { expect, test, type Page } from '@playwright/test';
import v3 from '../src/domain/fixtures/backup-v3.json' with { type: 'json' };

/** KT06: treino mais leve não vira base, a volta de uma pausa pergunta, e segundos não são quilos. */
type Entry = { key: string; name: string; mode: string; sets: object[] };
const entry = (name: string, weight: number, reps = 10, mode = 'reps'): Entry => ({ key: name.toLowerCase(), name, mode, sets: Array(3).fill({ reps, weight, kind: 'work' }) });
const log = (id: string, date: string, entries: Entry[], extra = {}) => ({ id, date, source: 'app', planId: 'p1', dayKey: 'TER', durationMin: 40, entries, ...extra });

async function open(page: Page, workouts: object[]) {
  const file = structuredClone(v3) as unknown as { data: Record<string, unknown> & { plans: Record<string, { days: Record<string, { exercises: unknown[] }> }>; meta: object } };
  const exercise = (id: string, name: string, extra: object) => ({ id, name, mode: 'reps', sets: 3, reps: 12, repMin: 8, repMax: 12, weight: 10, minutes: 20, km: 0, optional: false, alternatives: [], ...extra });
  for (const day of Object.values(file.data.plans['p1']!.days)) if (day.exercises.length) day.exercises = [exercise('s', 'Supino Reto', {}), exercise('p', 'Prancha', { mode: 'time', seconds: 30 })];
  file.data.workouts = workouts;
  file.data.meta = { ...file.data.meta, lastSeenVersion: '99.0.0', hintsSeen: { progressao: true } };
  await page.clock.setFixedTime(new Date(2026, 11, 22, 18)); // terça
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByLabel('Arquivo de backup').evaluate((input: HTMLInputElement, content) => {
    const files = new DataTransfer();
    files.items.add(new File([content], 'b.json', { type: 'application/json' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, JSON.stringify(file));
  const sheet = page.getByRole('dialog', { name: 'Restaurar backup' });
  await sheet.getByRole('button', { name: /Substituir tudo pelo backup/ }).click();
  const confirm = sheet.getByRole('button', { name: 'Substituir', exact: true });
  if (await confirm.count()) await confirm.click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
}
const load = (page: Page, name = 'Supino Reto') => page.getByRole('article', { name }).getByRole('textbox', { name: 'Carga da série 1', exact: true });

test('B1 e B4: depois do dia leve volta à carga normal, e a prancha fala em segundos', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await open(page, [log('w1', '2026-12-08', [entry('Supino Reto', 40), entry('Prancha', 10, 30, 'time')]), log('w2', '2026-12-15', [entry('Supino Reto', 35)], { light: 'carga' })]);
  await expect(load(page)).toHaveValue('40');
  const card = page.getByRole('article', { name: 'Supino Reto' });
  await expect(card.getByText(/^Última vez \(mais leve\), .*: 35×10/)).toBeVisible();
  await expect(card.getByText(/^Último treino normal, .*: 40×10/)).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/dia-leve-historico.png' });
  await expect(page.getByRole('article', { name: 'Prancha' }).getByText('Melhor: 30 s com 10 kg')).toBeVisible();
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  expect(errors).toEqual([]);
});

test('B5: a volta de uma pausa mantém a carga e deixa escolher', async ({ page }) => {
  await open(page, [log('w1', '2026-10-01', [entry('Supino Reto', 40, 12)])]);
  await expect(load(page)).toHaveValue('40');
  await expect(page.getByText('82 dias sem este exercício: abre com 40 kg. Confirme ou ajuste a carga.')).toBeVisible();
  const choices = page.getByRole('group', { name: 'Carga para voltar em Supino Reto' });
  await expect(choices.getByRole('button')).toHaveText(['Manter 40 kg', 'Mais leve: 35 kg', 'Subir para 42,5 kg']);
  await page.getByRole('article', { name: 'Supino Reto' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/volta-da-pausa.png' });
  await choices.getByRole('button', { name: 'Mais leve: 35 kg' }).click();
  await expect(load(page)).toHaveValue('35');
  await expect(choices).toHaveCount(0);
  await expect(page.getByText('82 dias sem este exercício: você escolheu 35 kg.')).toBeVisible();
});
