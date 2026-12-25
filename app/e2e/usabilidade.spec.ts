import { expect, test, type Page } from '@playwright/test';
import v3 from '../src/domain/fixtures/backup-v3.json' with { type: 'json' };

/** Uma fonte bem mais larga que a Roboto, como a que alguns aparelhos deixam escolher: Verdana no Windows, DejaVu no Linux. */
const WIDE = 'Verdana, "DejaVu Sans"';
/** KT09: tela estreita e texto ampliado. Alvos de toque de 44 px, nada cortado, nada sobreposto. */
const SIZES = [
  { name: '320-120', width: 320, height: 640, scale: 'grande' },
  { name: '360-120', width: 360, height: 740, scale: 'grande' },
  { name: '360-100', width: 360, height: 740, scale: 'padrao' },
  { name: '320-120-larga', width: 320, height: 640, scale: 'grande', font: WIDE },
  { name: '360-120-larga', width: 360, height: 740, scale: 'grande', font: WIDE }
] as const;

const sets = (weight: number, reps: number) => Array(3).fill({ reps, weight, kind: 'work' });
const NAMES = ['Supino Declinado com Halteres', 'Desenvolvimento com Halteres', 'Prancha', 'Tríceps na Polia Alta'];

async function restore(page: Page, size: (typeof SIZES)[number], theme: 'light' | 'dark', season: 'off' | 'auto' = 'off') {
  await page.setViewportSize({ width: size.width, height: size.height });
  const file = structuredClone(v3) as unknown as { data: Record<string, unknown> & { settings: object; plans: Record<string, { days: Record<string, { name?: string; exercises: unknown[] }> }>; meta: object } };
  for (const day of Object.values(file.data.plans['p1']!.days)) if (day.exercises.length) {
    day.name = 'Push: Peito, Ombro e Tríceps';
    day.exercises = NAMES.map((name, i) => ({ id: `e${i}`, name, mode: name === 'Prancha' ? 'time' : 'reps', seconds: 30, sets: 3, reps: 12, repMin: 8, repMax: 12, weight: 22.5, minutes: 20, km: 0, optional: false, alternatives: [] }));
  }
  file.data['workouts'] = [1, 3, 8, 10, 15, 17].map((d, i) => ({
    id: `w${i}`, date: `2026-12-${String(d).padStart(2, '0')}`, source: 'app', planId: 'p1', dayKey: 'TER', durationMin: 48,
    entries: NAMES.map(name => ({ key: name.toLowerCase(), name, mode: name === 'Prancha' ? 'time' : 'reps', sets: name === 'Prancha' ? sets(0, 30 + i) : sets(20 + i, 10) }))
  }));
  file.data.settings = { ...file.data.settings, textScale: size.scale, theme, seasonalTheme: season };
  file.data.meta = { ...file.data.meta, lastSeenVersion: '99.0.0', hintsSeen: { progressao: true, tour: true } };
  await page.clock.setFixedTime(new Date(2026, 11, 22, 18)); // terça
  await page.goto('/');
  if ('font' in size) await page.addStyleTag({ content: `body { font-family: ${size.font} !important }` });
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
}

/** O que falha na tela: alvo que não responde a 21 px do centro, texto que passa do botão, tela que rola de lado. */
async function problems(page: Page, root = 'body'): Promise<string[]> {
  return page.evaluate(async root => {
    const out: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) out.push(`rola de lado: ${doc.scrollWidth} em ${doc.clientWidth}`);
    const y0 = window.scrollY;
    const name = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 50) || el.tagName;
    for (const el of document.querySelectorAll<HTMLElement>(`${root} :is(button, a[href], input:not([hidden]), select, summary, textarea)`)) {
      if (!el.getClientRects().length || el.closest('[aria-hidden="true"], [inert]')) continue;
      // bloco recolhido não aparece (o teste das abas abre todos); os achados da decoração não são botão de uso
      if (!el.checkVisibility({ contentVisibilityAuto: false }) || el.closest('details:not([open])') && el.tagName !== 'SUMMARY') continue;
      if (/^(Gatinho de gorro|Presente escondido)$/.test(el.getAttribute('aria-label') ?? '')) continue;
      const fixed = !!el.closest('nav.fixed, header.fixed, [role="timer"]');
      if (!fixed) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow !== 'ellipsis') out.push(`texto passa do botão: ${name(el)}`);
      if (el.tagName === 'BUTTON' && el.scrollHeight > el.clientHeight + 4) out.push(`texto mais alto que o botão: ${name(el)}`);
      if (r.left < -1 || r.right > doc.clientWidth + 1) { out.push(`fora da tela: ${name(el)}`); continue; }
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const target = el.closest('label') ?? el;
      // sete dias lado a lado não cabem em 44 px de largura a 320 px: ali vale a altura
      const probes = el.closest('ol.grid-cols-7, .grid-cols-7') ? [[0, -21], [0, 21]] as const : [[0, -21], [0, 21], [-21, 0], [21, 0]] as const;
      const miss = probes.filter(([dx, dy]) => {
        const hit = document.elementFromPoint(x + dx, y + dy);
        return !hit || !(target.contains(hit) || hit.contains(target) && hit.closest('label') === target);
      });
      if (miss.length) { const [dx, dy] = miss[0]!; const hit = document.elementFromPoint(x + dx, y + dy); out.push(`alvo pequeno (${Math.round(r.width)}×${Math.round(r.height)}): ${name(el)}, coberto por ${hit ? `${hit.tagName} ${name(hit)}` : 'nada'}`); }
    }
    window.scrollTo(0, y0);
    return [...new Set(out)];
  }, root);
}

const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

for (const size of SIZES) {
  test(`treino e descanso sem corte em ${size.name}`, async ({ page }) => {
    await restore(page, size, 'light');
    await page.getByRole('button', { name: 'Treino', exact: true }).click();
    await page.getByRole('button', { name: /^Começar / }).first().click();
    const header = page.locator('[data-workout] > header');
    await expect(header).toBeVisible();
    await page.screenshot({ path: `test-results/kt09-sessao-${size.name}.png` });
    const found = [...await problems(page, '[data-workout]')];
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Série 1 feita' }).first().click();
    const bar = page.getByRole('timer', { name: 'Descanso' });
    await expect(bar).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/kt09-descanso-${size.name}.png` });
    found.push(...await problems(page, '[role="timer"]'));
    // tempo e botões do descanso: dentro da barra e sem um em cima do outro
    const box = (await bar.locator('> div').boundingBox())!;
    const parts = [...await bar.getByRole('button').all(), bar.locator('svg').first(), bar.getByText('Descanso', { exact: true })];
    const boxes = await Promise.all(parts.map(async p => (await p.boundingBox())!));
    boxes.forEach((b, i) => {
      if (b.x < box.x - 1 || b.x + b.width > box.x + box.width + 1) found.push(`descanso: peça ${i} fora da barra`);
      boxes.slice(i + 1).forEach((c, j) => { if (overlaps(b, c)) found.push(`descanso: ${i} sobre ${i + 1 + j}`); });
    });
    // com a fonte larga as dicas ocupam mais linhas: basta rolar para a próxima série aparecer inteira
    const second = page.getByRole('button', { name: 'Série 2 feita' }).first();
    if ('font' in size) await second.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const next = (await second.boundingBox())!;
    if (next.y + next.height > box.y) found.push('a próxima série fica atrás do descanso');
    expect(found).toEqual([]);
  });

  test(`abas sem corte em ${size.name}`, async ({ page }) => {
    await restore(page, size, 'dark');
    const found: string[] = [];
    for (const tab of ['Início', 'Plano', 'Treino', 'Progresso', 'Perfil']) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `test-results/kt09-${tab}-${size.name}.png`, fullPage: true });
      // também o que fica recolhido: blocos dos ajustes e detalhes
      if (tab === 'Perfil') for (const id of ['descanso', 'carga', 'durante', 'recordes', 'ilustracoes', 'avisos']) await page.locator(`[data-help="${id}"] h3 button`).click();
      await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
      found.push(...(await problems(page)).map(p => `${tab}: ${p}`));
    }
    expect([...new Set(found)]).toEqual([]);
  });
}

for (const theme of ['light', 'dark'] as const) for (const size of [SIZES[0], SIZES[2], SIZES[3]]) {
  test(`com a decoração de Natal, nada cortado em ${size.name} (${theme === 'light' ? 'claro' : 'escuro'})`, async ({ page }) => {
    await restore(page, size, theme, 'auto');
    const found: string[] = [];
    for (const tab of ['Início', 'Progresso', 'Perfil', 'Treino']) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `test-results/kt09-natal-${tab}-${theme}-${size.name}.png` });
      found.push(...(await problems(page)).map(p => `${tab}: ${p}`));
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: /^Começar / }).first().click();
    await page.getByRole('button', { name: 'Série 1 feita' }).first().click();
    await expect(page.getByRole('timer', { name: 'Descanso' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/kt09-natal-descanso-${theme}-${size.name}.png` });
    found.push(...(await problems(page, '[data-workout]')).map(p => `Sessão: ${p}`));
    expect([...new Set(found)]).toEqual([]);
  });
}
