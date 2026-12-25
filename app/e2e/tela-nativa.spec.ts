// KT16: ida e volta da tela Sobre em Kotlin. O Android é o de memória dos testes; aqui a "tela nativa" é o teste
// gravando no banco por fora da página, como o SettingsEdit faz, e avisando a volta.
import { expect, test, type Page } from '@playwright/test';
import { memoryCopy } from '../src/storage/testing-native';

async function android(page: Page, routes = ['sobre'], fails = false) {
  const native = memoryCopy(), opened: { route: string; input: string }[] = [];
  await page.exposeFunction('baseDescribe', () => native.describe());
  await page.exposeFunction('baseCall', async (method: string, input: string) => JSON.stringify(await native.bridge.call(method, JSON.parse(input) as object) ?? null));
  await page.exposeFunction('screenOpen', (o: { route: string; input: string }) => { if (fails) throw new Error('ActivityNotFoundException'); opened.push(o); });
  await page.addInitScript(routes => {
    const out = globalThis as unknown as Record<string, (...a: unknown[]) => Promise<unknown>> & { Capacitor: unknown; comeBack: (r: object) => void };
    const listeners: ((r: object) => void)[] = [];
    out.comeBack = r => listeners.forEach(l => l(r));
    out.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android',
      Plugins: {
        NativeCore: {
          describe: () => out.baseDescribe!(),
          data: async (o: { method: string; input: string }) => ({ value: await out.baseCall!(o.method, o.input) }),
          diagnostics: async () => ({ device: { package: 'com.treinopersonalizado.app.novo', version: '3.43.0' }, journal: { events: [], marks: {} } })
        },
        NativeScreens: { routes: async () => ({ routes }), open: (o: object) => out.screenOpen!(o), addListener: async (_: string, cb: (r: object) => void) => { listeners.push(cb); return {}; } }
      }
    };
  }, routes);
  const back = (action?: string) => page.evaluate(r => (globalThis as unknown as { comeBack(r: object): void }).comeBack(r), { route: 'sobre', ...(action ? { action } : {}) });
  /** O que a tela em Kotlin grava. */
  const theme = async (value: string) => {
    const { native: db, world } = native.current()!.db, old = world().tables.get('settings')![0]![1] as object;
    const r = await db.send({ name: 'data.apply', version: 1, attemptId: `kotlin-${world().revision}`, expectedRevision: world().revision, input: { changes: [{ c: 'settings', id: '', v: { ...old, theme: value } }] } });
    expect(r.ok).toBe(true);
  };
  return { native, opened, back, theme };
}
const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const button = (page: Page) => page.getByRole('button', { name: 'Abrir a tela Sobre nova (em teste)' });

test('com um treino aberto, a tela nova muda o tema e nada do treino se perde', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const { native, opened, back, theme } = await android(page);
  await page.goto('/');
  await tab(page, 'Plano').click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
  await tab(page, 'Perfil').click();
  await page.getByRole('button', { name: 'Usar o banco novo' }).click();
  await page.getByRole('button', { name: 'Passar agora' }).click();
  await tab(page, 'Treino').click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  await page.getByRole('article').first().getByRole('button', { name: 'Série 1 feita' }).click();
  await tab(page, 'Perfil').click();
  await button(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/tela-nativa.png' });
  await button(page).click();
  await expect.poll(() => opened.length).toBe(1);
  expect(JSON.parse(opened[0]!.input)).toMatchObject({ look: { textPercent: 100 }, version: expect.any(String) });
  // o que estava pendente foi gravado antes de abrir
  expect(JSON.stringify(native.current()!.db.world().draft)).toContain('"done":true');

  const scroll = await page.evaluate(() => window.scrollY);
  const rest = await page.getByRole('timer').count();
  await theme('light');
  await back();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  expect(await page.getByRole('timer').count(), 'o descanso continua').toBe(rest);

  // a página continua gravando, sem desfazer o ajuste
  await tab(page, 'Treino').click();
  await expect(page.getByText(/1\/\d+ séries/)).toBeVisible();
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  await expect.poll(() => native.current()!.db.world().tables.get('workouts')?.length).toBe(1);
  expect(native.current()!.db.world().tables.get('settings')![0]![1]).toMatchObject({ theme: 'light' });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  // o relatório pedido por ela abre, mesmo com a página recomeçada em outra aba
  await expect(tab(page, 'Perfil')).toBeVisible();
  await expect.poll(async () => { await back('relatorio'); return page.getByRole('dialog', { name: 'Relatório do app' }).count(); }).toBe(1);
});

test('o Histórico novo abre com a aparência da página; se falhar, o da página continua', async ({ page, context }) => {
  const { opened } = await android(page, ['historico']);
  await page.goto('/');
  await tab(page, 'Progresso').click();
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await page.getByRole('button', { name: /atividade/i }).first().click();
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  const open = (p: Page) => p.getByRole('button', { name: 'Abrir o Histórico novo (em teste)' });
  await open(page).click();
  await expect.poll(() => opened.map(o => o.route)).toEqual(['historico']);
  expect(Object.keys(JSON.parse(opened[0]!.input) as object)).toEqual(['look']);
  const other = await context.newPage();
  await android(other, ['historico'], true);
  await other.goto('/');
  await tab(other, 'Progresso').click();
  await other.getByRole('tab', { name: 'Histórico' }).click();
  await open(other).click();
  await expect(other.getByText('A tela nova não abriu neste aparelho. O histórico continua aqui.')).toBeVisible();
  await expect(other.getByText('Corrida · 30 min')).toBeVisible();
});

test('as Estatísticas novas recebem os cartões escolhidos e o grupo dos exercícios', async ({ page }) => {
  const { opened } = await android(page, ['estatisticas']);
  await page.addInitScript(() => localStorage.setItem('tp-progresso-cartoes', JSON.stringify({ order: ['grupos', 'calor'], hidden: ['volume'] })));
  await page.goto('/');
  await tab(page, 'Progresso').click();
  await page.getByRole('button', { name: 'Abrir as Estatísticas novas (em teste)' }).click();
  await expect.poll(() => opened.map(o => o.route)).toEqual(['estatisticas']);
  const input = JSON.parse(opened[0]!.input) as { cards: string[]; groups: object };
  expect(Object.keys(input).sort()).toEqual(['cards', 'groups', 'look']);
  expect(input.cards.filter(c => c === 'calor' || c === 'grupos')).toEqual(['grupos', 'calor']);
  expect(input.cards).not.toContain('volume');
});

test('se a tela nova não abrir, os botões da página continuam; no app oficial ela nem aparece', async ({ page, context }) => {
  await android(page, ['sobre'], true);
  await page.goto('/');
  await tab(page, 'Perfil').click();
  await button(page).click();
  await expect(page.getByText('A tela nova não abriu neste aparelho. Use os botões abaixo.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerar relatório' })).toBeVisible();
  const other = await context.newPage();
  await android(other, []);
  await other.goto('/');
  await tab(other, 'Perfil').click();
  await expect(other.getByRole('button', { name: 'Gerar relatório' })).toBeVisible();
  await expect(button(other)).toHaveCount(0);
});
