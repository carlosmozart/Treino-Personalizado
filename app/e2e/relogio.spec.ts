import { expect, test, type Page } from '@playwright/test';

// Health Connect de mentira: o APK de verdade usa o plugin nativo; aqui só o que ele responde.
async function fakeHealthConnect(page: Page) {
  await page.addInitScript(() => {
    const g = globalThis as unknown as Record<string, unknown>;
    const granted = new Set<string>();
    const writes: unknown[] = [];
    g.__hcWrites = writes;
    g.__opened = [];
    const ms = (iso: string) => new Date(iso).getTime();
    g.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        HealthConnect: {
          status: async () => ({ status: 'available', granted: [...granted] }),
          request: async ({ kinds }: { kinds: string[] }) => { kinds.forEach(k => granted.add(k)); return { granted: [...granted] }; },
          openSettings: async () => {},
          heartRate: async ({ start, end }: { start: string; end: string }) => {
            const samples: [number, number][] = [];
            for (let t = ms(start) + 60_000; t < ms(end); t += 60_000) samples.push([t, 110 + ((t / 60_000) % 40)]);
            return { samples, origins: ['com.mi.health'] };
          },
          sleep: async () => {
            const end = new Date(); end.setHours(7, 0, 0, 0);
            const start = end.getTime() - 450 * 60_000;
            return { sessions: [{ start, end: end.getTime(), origin: 'com.mi.health', stages: [[start, start + 20 * 60_000, 1], [start + 20 * 60_000, end.getTime(), 4]] }] };
          },
          steps: async ({ start }: { start: string }) => {
            const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            return { days: [{ date: start, count: 5000 }, { date: today, count: 6240 }] };
          },
          exercises: async () => ({ sessions: [{ start: (g.__run ??= Date.now() - 86_400_000) as number, end: (g.__run as number) + 32 * 60_000, type: 56, title: null, origin: 'com.mi.health', clientId: null }] }),
          writeWorkout: async (w: unknown) => { writes.push(w); },
          deleteWorkouts: async () => {},
          heartTotals: async () => ({ totals: { count: 0, avg: null, max: null, min: null, origins: [] } }),
          sleepTotals: async () => ({ totals: { minutes: 0, origins: [] } }),
          probe: async () => ({ result: { heart: { records: 0, origins: [] }, sleep: { records: 0, origins: [] }, steps: { records: 2, origins: ['com.mi.health'] }, exercise: { records: 0, origins: [] }, heartTotals: { count: 0, avg: null, origins: [] }, sleepTotals: { minutes: 0, origins: [] } } }),
          watchApp: async () => ({ package: 'com.mi.health' }),
          openWatchApp: async () => { (g.__opened as string[]).push('com.mi.health'); return { package: 'com.mi.health' }; }
        }
      }
    };
  });
}

test('relógio: ligar no Perfil, sono e passos no Início, treino gravado e batimentos no histórico', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await fakeHealthConnect(page);
  await page.clock.install({ time: new Date(2026, 10, 30, 18) }); // segunda
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar ABC 3×' }).click();

  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  await page.getByRole('switch', { name: 'Gravar os treinos no Health Connect' }).check();
  await expect(page.getByText(/^Falta liberar/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver o que chegou do relógio (7 dias)' }).click();
  const arrived = page.getByRole('list', { name: 'O que chegou do relógio' });
  await expect(arrived).toContainText('Sono: 1 noite (de Mi Fitness); esta noite 7 h 10 min');
  await expect(arrived).toContainText(/Atividades: corrida \(Mi Fitness, \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}, 32 min\)/);
  await expect(arrived).not.toContainText('Nada chegou ainda');
  await expect(arrived).not.toContainText('permissão');
  await arrived.screenshot({ path: 'test-results/relogio-perfil.png' });

  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const card = page.getByRole('region', { name: 'Relógio' });
  await expect(card.getByTestId('sono-da-noite')).toHaveText('7 h 10');
  await expect(card.getByTestId('passos-de-hoje')).toHaveText('6.240');
  await expect(card).toContainText('média 5.000');
  await expect(card.getByTestId('batimentos-24h')).toHaveText(/^\d+\sbpm$/);
  await expect(card.getByTestId('relogio-quando')).toHaveText(/^último dado /);
  await card.screenshot({ path: 'test-results/relogio-inicio.png' });

  // treino de 40 min: gravado no Health Connect e, com os batimentos, no histórico
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  // Y64: lembra de iniciar no relógio
  const reminder = page.getByRole('region', { name: 'Lembrete do relógio' });
  await expect(reminder).toContainText('Inicie o treino no relógio também');
  await reminder.screenshot({ path: 'test-results/relogio-lembrete.png' });
  await reminder.getByRole('button', { name: 'Já iniciei' }).click();
  await expect(reminder).toHaveCount(0);
  const first = page.getByRole('article').first();
  await first.getByRole('button', { name: /^Opções de / }).click();
  await page.getByRole('button', { name: 'Marcar todas as séries' }).click();
  await page.clock.fastForward('40:00');
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();
  await expect(page.getByRole('heading', { name: 'Treino salvo' })).toBeVisible();
  await page.clock.fastForward(3000);
  await expect.poll(() => page.evaluate(() => ((globalThis as unknown as { __hcWrites: { title: string }[] }).__hcWrites).map(w => w.title))).toEqual([expect.stringMatching(/^Segunda: A:/)]);
  await page.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await expect(page.getByText(/bpm de média, \d+ máx\./)).toBeVisible();

  // KT10: no histórico, dá para dizer que os batimentos não são deste treino, e voltar atrás
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await page.getByRole('button', { name: /bpm de média/ }).click();
  await expect(page.getByTestId('batimentos-do-treino')).toContainText('de Mi Fitness');
  await page.getByTestId('batimentos-do-treino').locator('..').screenshot({ path: 'test-results/relogio-desvincular.png' });
  await page.getByRole('button', { name: 'Não são deste treino' }).click();
  await expect(page.getByTestId('batimentos-do-treino')).toHaveCount(0);
  await expect(page.getByText('Sem os batimentos do relógio, como você pediu.')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar a buscar' }).click();
  await expect(page.getByText('Sem os batimentos do relógio, como você pediu.')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('relógio: sem permissão, o diagnóstico explica em vez de vir vazio', async ({ page }) => {
  await fakeHealthConnect(page);
  await page.addInitScript(() => {
    const hc = (globalThis as unknown as { Capacitor: { Plugins: { HealthConnect: Record<string, unknown> } } }).Capacitor.Plugins.HealthConnect;
    hc.request = async () => ({ granted: [] }); // a pessoa negou tudo
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  // Y55: a explicação longa foi para a Ajuda, que abre já no tópico
  await page.getByRole('button', { name: 'Como ligar no relógio' }).click();
  const help = page.getByRole('dialog', { name: 'Ajuda' });
  await expect(help.getByRole('button', { name: /^Relógio \(Redmi Watch/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(help.getByText(/em Perfil › Health Connect, ligue o compartilhamento/)).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  await expect(page.getByRole('alert')).toContainText('O Health Connect não liberou tudo');
  await expect(page.getByText(/^Falta liberar: batimentos, sono, passos, atividades/)).toBeVisible();
  await page.getByRole('button', { name: 'Ver o que chegou do relógio (7 dias)' }).click();
  await expect(page.getByRole('list', { name: 'O que chegou do relógio' })).toHaveText('Este app ainda não tem permissão para ler nada. Toque em "Liberar no Health Connect" acima.');
});

test('relógio: sem nada chegando, o Início explica, sincroniza e abre o Mi Fitness; erro à vista', async ({ page }) => {
  await fakeHealthConnect(page);
  await page.addInitScript(() => {
    const hc = (globalThis as unknown as { Capacitor: { Plugins: { HealthConnect: Record<string, unknown> } } }).Capacitor.Plugins.HealthConnect;
    let calls = 0;
    hc.heartRate = async () => ({ samples: [] });
    hc.steps = async () => ({ days: [] });
    hc.sleep = async () => { calls++; if (calls === 1) throw Object.assign(new Error('Falhou a leitura'), { code: 'HC_ERROR' }); return { sessions: [] }; };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const card = page.getByRole('region', { name: 'Relógio' });
  await expect(card.getByRole('alert', { name: 'Erros do relógio' })).toHaveText('Sono: Falhou a leitura (HC_ERROR)');
  await card.getByRole('button', { name: 'Sincronizar com o relógio' }).click();
  await expect(card.getByRole('alert', { name: 'Erros do relógio' })).toHaveCount(0);
  await expect(card.getByTestId('passos-de-hoje')).toHaveText('0');
  await expect(card.getByTestId('batimentos-24h')).toHaveText('—');
  await expect(card).toContainText('nada em 24 h');
  await expect(card.getByText(/^Nada chegou ainda\. Quem passa os dados do relógio para o Health Connect é o Mi Fitness/)).toBeVisible();
  await card.getByRole('button', { name: 'Abrir o Mi Fitness para sincronizar o relógio' }).click();
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened)).toEqual(['com.mi.health']);
  await card.screenshot({ path: 'test-results/relogio-inicio-vazio.png' });
});

test('relógio: a leitura um a um vem vazia e os totais do Health Connect suprem (Mi Fitness)', async ({ page }) => {
  await fakeHealthConnect(page);
  await page.addInitScript(() => {
    const hc = (globalThis as unknown as { Capacitor: { Plugins: { HealthConnect: Record<string, unknown> } } }).Capacitor.Plugins.HealthConnect;
    hc.heartRate = async () => ({ samples: [] });
    hc.sleep = async () => ({ sessions: [] });
    hc.exercises = async () => ({ sessions: [] });
    hc.heartTotals = async () => ({ totals: { count: 40, avg: 121.6, max: 158, min: 88, origins: ['com.mi.health'] } });
    hc.sleepTotals = async () => ({ totals: { minutes: 430, origins: ['com.mi.health'] } });
    hc.probe = async () => ({ result: { heart: { records: 0, origins: [] }, sleep: { records: 0, origins: [] }, steps: { records: 3, origins: ['com.mi.health'] }, exercise: { records: 0, origins: [] }, heartTotals: { count: 40, avg: 121.6, origins: ['com.mi.health'] }, sleepTotals: { minutes: 430, origins: ['com.mi.health'] } } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  await page.getByRole('button', { name: 'Ver o que chegou do relógio (7 dias)' }).click();
  await expect(page.getByRole('list', { name: 'O que chegou do relógio' })).toContainText('Batimentos: nada em 30 dias');
  // as linhas técnicas ficam fechadas em "Detalhes técnicos"
  const tech = page.getByRole('list', { name: 'Detalhes técnicos do relógio' });
  await expect(tech).toBeHidden();
  await page.getByText('Detalhes técnicos (para relatar um problema)').click();
  await expect(tech).toContainText('Leitura um a um: batimentos 0, sono 0, passos 3 (Mi Fitness), atividades 0');
  await expect(tech).toContainText('Totais do Health Connect: batimentos 40 medidas, média 122 bpm (Mi Fitness); sono 430 min (Mi Fitness)');
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const card = page.getByRole('region', { name: 'Relógio' });
  await expect(card.getByTestId('sono-da-noite')).toHaveText('7 h 10');
  await expect(card.getByTestId('batimentos-24h')).toHaveText('122 bpm');
  await expect(card).toContainText('média em 24 h');
});

test('relógio: o diagnóstico mostra o último batimento do ano e libera o histórico (mais de 30 dias)', async ({ page }) => {
  await fakeHealthConnect(page);
  await page.addInitScript(() => {
    const g = globalThis as unknown as { Capacitor: { Plugins: { HealthConnect: Record<string, unknown> } }; __asked: string[][] };
    const hc = g.Capacitor.Plugins.HealthConnect;
    g.__asked = [];
    let history = false;
    const request = hc.request as (o: { kinds: string[] }) => Promise<{ granted: string[] }>;
    hc.request = async (o: { kinds: string[] }) => { g.__asked.push(o.kinds); if (o.kinds.includes('history') && g.__asked.length > 1) history = true; return request(o); };
    hc.heartRate = async () => ({ samples: [] });
    hc.probe = async () => ({ result: {
      heart: { records: 0, origins: [] }, sleep: { records: 1, origins: ['com.mi.health'] }, steps: { records: 3, origins: ['com.mi.health'] }, exercise: { records: 0, origins: [] },
      heartTotals: { count: 0, avg: null, origins: [] }, sleepTotals: { minutes: 0, origins: [] },
      lastHeart: history ? { at: new Date(2026, 9, 2, 14, 5).getTime(), bpm: 74, origin: 'com.mi.health' } : null,
      history: { available: true, granted: history }
    } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  // ligar já pede o histórico junto
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __asked: string[][] }).__asked[0])).toContain('history');
  await page.getByRole('button', { name: 'Ver o que chegou do relógio (7 dias)' }).click();
  const arrived = page.getByRole('list', { name: 'O que chegou do relógio' });
  await expect(arrived).toContainText('Último batimento no Health Connect: nenhum no último ano que este app possa ler');
  await page.getByRole('button', { name: 'Liberar o histórico' }).click();
  await expect(arrived).toContainText('Último batimento no Health Connect: 02/10/2026, 14:05, 74 bpm (Mi Fitness)');
  await expect(page.getByRole('button', { name: 'Liberar o histórico' })).toHaveCount(0);
});

test('relógio: a corrida que o relógio gravou entra como atividade com um toque (Y51)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await fakeHealthConnect(page); // devolve uma corrida de 32 min de ontem (Mi Fitness)
  await page.clock.install({ time: new Date(2026, 11, 17, 18) });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();

  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const gravou = page.getByRole('region', { name: 'Relógio' }).getByTestId('atividades-do-relogio');
  await expect(gravou).toContainText(/Corrida · 32\smin · ontem\s\d\d:\d\d/);
  await gravou.screenshot({ path: 'test-results/relogio-atividade.png' });
  await gravou.getByRole('button', { name: 'Registrar Corrida de 32 min' }).click();
  await expect(gravou).toHaveCount(0);

  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await expect(page.getByRole('list', { name: 'Atividades de Dezembro de 2026' })).toContainText('Corrida · 32 min');
  // registrada uma vez, não volta ao ler de novo
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByRole('button', { name: 'Sincronizar com o relógio' }).click();
  await expect(page.getByRole('button', { name: 'Sincronizar com o relógio' })).toHaveText('Sincronizar');
  await expect(gravou).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('relógio: "Agora não" dispensa a atividade do relógio', async ({ page }) => {
  await fakeHealthConnect(page);
  await page.clock.install({ time: new Date(2026, 11, 17, 18) });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const gravou = page.getByTestId('atividades-do-relogio');
  await gravou.getByRole('button', { name: 'Não registrar Corrida' }).click();
  await expect(gravou).toHaveCount(0);
  // o cartão monta de novo (outra aba e volta) e lê de novo: continua dispensada
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByRole('button', { name: 'Sincronizar com o relógio' }).click();
  await expect(page.getByRole('button', { name: 'Sincronizar com o relógio' })).toHaveText('Sincronizar');
  await expect(gravou).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('treino-hc-atividades-dispensadas'))).toMatch(/^\["relogio-\d+-56"\]$/);
});

test('relógio: o Início mostra o que o relógio gravou hoje e avisa quando ele para de sincronizar', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await fakeHealthConnect(page);
  await page.clock.install({ time: new Date(2026, 11, 18, 21) });
  // o dia do Carlos em 18/12: musculação às 13:03 e elíptico às 13:30; o relógio parou de passar às 16:50
  await page.addInitScript(() => {
    const hc = (globalThis as unknown as { Capacitor: { Plugins: { HealthConnect: Record<string, unknown> } } }).Capacitor.Plugins.HealthConnect;
    const at = (h: number, m: number, day = 18) => new Date(2026, 11, day, h, m).getTime();
    hc.exercises = async () => ({ sessions: [
      { start: at(18, 0, 17), end: at(18, 32, 17), type: 56, title: null, origin: 'com.mi.health', clientId: null },
      { start: at(13, 3), end: at(13, 29), type: 70, title: null, origin: 'com.mi.health', clientId: null },
      { start: at(13, 30), end: at(13, 43), type: 25, title: 'Corrida intervalada (básica)', origin: 'com.mi.health', clientId: null }
    ] });
    hc.heartRate = async ({ start }: { start: string }) => {
      const samples: [number, number][] = [];
      for (let t = new Date(start).getTime(); t <= at(17, 0); t += 600_000) samples.push([t, 70 + (t / 600_000) % 30]);
      return { samples };
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  await page.getByRole('button', { name: 'Início', exact: true }).click();

  const card = page.getByRole('region', { name: 'Relógio' });
  const today = card.getByRole('list', { name: 'Hoje no relógio' });
  await expect(today).toContainText(/Musculação · 26\smin · 13:03\s*sem treino no app/);
  await expect(today).toContainText(/Elíptico · 13\smin · 13:30/);
  await expect(card.getByRole('list', { name: 'Atividades do relógio para registrar' })).toContainText(/Corrida · 32\smin · ontem\s18:00/);
  await expect(card.getByRole('status')).toHaveText('O relógio não passa dados desde 16:50. Abra o Mi Fitness para sincronizar.');
  await expect(card.getByRole('button', { name: 'Abrir o Mi Fitness para sincronizar o relógio' })).toBeVisible();
  await card.screenshot({ path: 'test-results/relogio-inicio-novo.png' });

  await today.getByRole('button', { name: 'Registrar Elíptico de 13 min' }).click();
  await expect(today).toContainText('✓ registrada');
  expect(errors).toEqual([]);
});

test('relógio: sono e passos das últimas 4 semanas no Progresso', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await fakeHealthConnect(page);
  await page.clock.install({ time: new Date(2026, 11, 18, 21) });
  await page.addInitScript(() => {
    const hc = (globalThis as unknown as { Capacitor: { Plugins: { HealthConnect: Record<string, unknown> } } }).Capacitor.Plugins.HealthConnect;
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // 28 noites: de 5 h 30 a 8 h, uma de cada vez; passos de 4.000 a 13.000
    hc.sleep = async () => ({ sessions: Array.from({ length: 28 }, (_, i) => {
      const end = new Date(2026, 11, 18 - i, 7, 0).getTime();
      return { start: end - (330 + (i % 6) * 30) * 60_000, end, origin: 'com.mi.health', stages: [] };
    }) });
    hc.steps = async () => ({ days: Array.from({ length: 28 }, (_, i) => ({ date: key(new Date(2026, 11, 18 - i)), count: 4000 + (i % 10) * 1000 })) });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Dispensar o tour' }).click();
  await page.getByRole('button', { name: 'Perfil', exact: true }).click();
  await page.getByRole('button', { name: /^Relógio \(Health Connect\)/ }).click();
  await page.getByRole('switch', { name: /^Ler do relógio/ }).check();
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();

  const card = page.getByRole('region', { name: 'Sono e passos' });
  await expect(card.getByTestId('sono-media')).toHaveText(/^Média de 6 h \d\d por noite em 28 noites · \d+ com menos de 6 h \(em laranja\)$/);
  await expect(card.getByTestId('passos-media')).toHaveText(/^Média de [\d.]+ por dia · melhor: 13\.000 em \d\d\/\d\d$/);
  await expect(card.getByRole('img', { name: /^Sono por noite/ })).toBeVisible();
  await expect(card.getByRole('img', { name: /^Passos por dia/ })).toBeVisible();
  await expect(card.getByTestId('sono-e-treino')).toHaveText('Para comparar, faltam treinos com o sono da noite anterior gravado pelo relógio (0 de 4).');
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: 'test-results/relogio-progresso.png' });
  expect(errors).toEqual([]);
});
