import { expect, test, type Page } from '@playwright/test';
import v3 from '../src/domain/fixtures/backup-v3.json' with { type: 'json' };

/** KT05: no assistido, evoluir é tirar ajuda; no último pino, o app não promete mais peso. */
const GRAV = 'Barra Fixa Assistida (Gravitron)';
const PINS = [15, 20, 25, 30, 35, 40];

function backup() {
  const file = structuredClone(v3) as unknown as { data: Record<string, unknown> & { plans: Record<string, { days: Record<string, { exercises: unknown[] }> }>; settings: object; meta: object } };
  const exercise = (id: string, name: string, weight: number) => ({ id, name, mode: 'reps', sets: 3, reps: 12, repMin: 8, repMax: 12, increment: 5, weight, minutes: 20, km: 0, optional: false, alternatives: [], stack: PINS });
  for (const day of Object.values(file.data.plans['p1']!.days)) if (day.exercises.length) day.exercises = [exercise('g', GRAV, 30), exercise('l', 'Leg Press', 40)];
  const entry = (key: string, name: string, weight: number) => ({ key, name, mode: 'reps', sets: Array(3).fill({ reps: 12, weight, kind: 'work' }) });
  file.data.workouts = [{ id: 'w1', date: '2026-12-01', source: 'app', planId: 'p1', dayKey: 'TER', durationMin: 40, entries: [entry('barra fixa assistida (gravitron)', GRAV, 30), entry('leg press', 'Leg Press', 40)] }];
  file.data.settings = { ...file.data.settings, dailyForm: true };
  file.data.meta = { ...file.data.meta, lastSeenVersion: '99.0.0' };
  return JSON.stringify(file);
}

async function start(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 11, 22, 18)); // terça
  await page.goto('/');
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByLabel('Arquivo de backup').evaluate((input: HTMLInputElement, content) => {
    const files = new DataTransfer();
    files.items.add(new File([content], 'b.json', { type: 'application/json' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, backup());
  const sheet = page.getByRole('dialog', { name: 'Restaurar backup' });
  await sheet.getByRole('button', { name: /Substituir tudo pelo backup/ }).click();
  const confirm = sheet.getByRole('button', { name: 'Substituir', exact: true });
  if (await confirm.count()) await confirm.click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
}

test('A1 e A5: menos ajuda ao evoluir, e o último pino sem prometer peso', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await start(page);
  const grav = page.getByRole('article', { name: GRAV });
  await expect(grav.getByRole('textbox', { name: 'Carga da série 1', exact: true })).toHaveValue('25');
  await expect(grav.getByText('−5 kg de ajuda: 12 reps nas 3 séries.')).toBeVisible();
  await expect(grav.getByText('Melhor: 30 kg de ajuda × 12')).toBeVisible();
  await page.screenshot({ path: 'test-results/ajuda.png' });
  const leg = page.getByRole('article', { name: 'Leg Press' });
  await expect(leg.getByRole('textbox', { name: 'Carga da série 1', exact: true })).toHaveValue('40');
  await expect(leg.getByText(/já é o último pino da máquina\. Para seguir evoluindo, tente 13 reps/)).toBeVisible();
  await leg.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/ultimo-pino.png' });
  expect(errors).toEqual([]);
});

test('A2: o dia leve dá mais ajuda no assistido e menos peso na máquina', async ({ page }) => {
  await start(page);
  const form = page.getByRole('region', { name: 'Como você está hoje' });
  for (const field of ['Sono', 'Energia']) await form.getByRole('radio', { name: `${field}: 1` }).click();
  await form.getByRole('button', { name: 'Pronto' }).click();
  await page.getByRole('button', { name: '10% a menos na carga' }).click();
  await expect(page.getByRole('article', { name: GRAV }).getByRole('textbox', { name: 'Carga da série 1', exact: true })).toHaveValue('30');
  await expect(page.getByRole('article', { name: 'Leg Press' }).getByRole('textbox', { name: 'Carga da série 1', exact: true })).toHaveValue('35');
  await expect(page.getByText(/nos assistidos, mais ajuda ou uma série a menos/)).toBeVisible();
  await page.screenshot({ path: 'test-results/dia-leve.png' });
});
