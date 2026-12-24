// KT12: o ensaio da cópia roda com o relatório do APK de teste, com o IndexedDB e as fotos de verdade do navegador.
import { expect, test, type Page } from '@playwright/test';

/** Um DataCopy simples: guarda os lotes e devolve o que recebeu. */
const fakeAndroid = (page: Page, mode: 'ok' | 'full' | 'official') => page.addInitScript(kind => {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  type Rec = { c: string; id: string; v: any };
  let parts: Rec[][] = [], records: Rec[] = [], photos: any[] = [], session: unknown = null, revision = 0;
  const blocks: Record<string, number> = {}, called: string[] = [];
  (globalThis as any).copyCalls = called;
  const answer = (method: string, i: any): unknown => {
    called.push(method);
    if (kind === 'full') throw Object.assign(new Error('NoSpace'), { code: 'NO_SPACE' });
    switch (method) {
      case 'begin': parts = []; records = []; photos = []; return { generation: 'geracao-0001', schema: 1, resumed: false };
      case 'staged': return [];
      case 'stage': parts[i.part] = i.changes; return {};
      case 'send':
        if (i.name === 'draft.save') session = i.input.session; else records = parts.flat();
        return { ok: true, attemptId: i.attemptId, revision: ++revision };
      case 'photoBlock': blocks[i.id + i.kind] = i.offset + atob(i.data).length; return {};
      case 'photo': photos.push({ id: i.id, meta: i.meta, full: { ...i.full, size: blocks[`${i.id}full`] }, thumb: { ...i.thumb, size: blocks[`${i.id}thumb`] } }); return {};
      case 'photos': return photos;
      case 'check': return { integrity: 'ok', references: true, workouts: 0, exercises: 0, sets: 0, volumeG: 0, peakBytes: 2 ** 21 };
      case 'page': return { revision, records, next: null };
      case 'draft': return { revision, session };
      case 'workouts': return { items: [], next: null };
      default: return null;
    }
  };
  (globalThis as any).Capacitor = {
    isNativePlatform: () => true, getPlatform: () => 'android',
    Plugins: {
      NativeCore: {
        describe: async () => ({ minContract: 1, contract: 1, base: 'indexeddb', migration: 'none', revision: 0, features: [] }),
        diagnostics: async () => ({ device: { package: `com.treinopersonalizado.app${kind === 'official' ? '' : '.novo'}`, version: '3.43.0' }, journal: { events: [], marks: {} } }),
        // KT15: um motor que não responde o combinado, para o relatório acusar
        engine: async () => { if (kind === 'full') throw new Error('JSONException'); return { value: '{}' }; }
      },
      DataCopy: { call: async (o: { method: string; input: string }) => ({ value: JSON.stringify(answer(o.method, JSON.parse(o.input))) }) }
    }
  };
}, mode);

async function report(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('tp-fotos', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore('meta'); open.result.createObjectStore('full'); };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(['meta', 'full'], 'readwrite'), image = (n: number) => new Blob([new Uint8Array(n).fill(7)], { type: 'image/jpeg' });
      tx.objectStore('meta').put({ id: 'f1', date: '2026-10-01', pose: 'frente', createdAt: '2026-10-01T10:00:00.000Z', w: 10, h: 10, thumb: image(900) }, 'f1');
      tx.objectStore('full').put(image(600_000), 'f1');
      tx.oncomplete = () => { open.result.close(); resolve(); };
    };
  }));
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Gerar relatório' }).click();
  return page.getByRole('region', { name: 'Texto do relatório' });
}

test('copia os dados e a foto, confere e escreve o resultado no relatório', async ({ page }) => {
  await fakeAndroid(page, 'ok');
  const text = await report(page);
  await expect(text).toContainText('[ok] Ensaio do banco novo: a cópia ficou igual');
  await expect(text).toContainText('== Ensaio da cópia para o banco novo');
  await expect(text).toContainText('até 2,0 MB; reaberto: sim; recomeços: 0; fotos: 1');
  await expect(text).not.toContainText('DIFERENTE');
  await expect(text).toContainText('[OLHAR] Motor novo ao lado do atual:');
  await expect(text).toContainText('== Motor novo, só comparado');
  const calls = await page.evaluate(() => (globalThis as unknown as { copyCalls: string[] }).copyCalls);
  expect(calls.filter(c => c === 'photoBlock')).toHaveLength(4); // 600 mil bytes em três, mais a miniatura
  expect(calls.at(-1)).toBe('end');
});

test('sem espaço: o relatório sai do mesmo jeito e diz o motivo', async ({ page }) => {
  await fakeAndroid(page, 'full');
  await expect(await report(page)).toContainText('[OLHAR] Ensaio do banco novo: não terminou: falta espaço no aparelho');
  await expect(page.getByRole('region', { name: 'Texto do relatório' })).toContainText('[OLHAR] Motor novo: JSONException');
});

test('no app oficial o ensaio não roda', async ({ page }) => {
  await fakeAndroid(page, 'official');
  const text = await report(page);
  await expect(text).toContainText('Conferência:');
  await expect(text).not.toContainText('Ensaio');
  await expect(text).not.toContainText('Motor novo');
  expect(await page.evaluate(() => (globalThis as unknown as { copyCalls: string[] }).copyCalls)).toEqual([]);
});
