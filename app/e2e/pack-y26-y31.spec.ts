import { expect, test, type Page } from '@playwright/test';

async function ppl(page: Page) {
  await page.getByRole('button', { name: 'Plano', exact: true }).click();
  await page.getByRole('button', { name: 'Escolher um modelo' }).click();
  await page.getByRole('button', { name: 'Usar PPL do app original' }).click();
}

test('Y26 e Y28: observação do treino no topo e "Diferente do plano" no resumo, levando só o marcado', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 11, 7, 10)); // segunda
  await page.goto('/');
  await ppl(page);

  // Y28: a observação do dia, no menu do treino
  await page.getByRole('button', { name: /^Editar / }).first().click();
  await page.getByLabel('Observação do treino').fill('Descanso rigoroso. Se faltar tempo, tire a última série.');
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByText('✎ Descanso rigoroso.', { exact: false }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.getByRole('button', { name: /^Começar / }).first().click();
  await expect(page.getByRole('region', { name: 'Observação do treino' })).toContainText('Descanso rigoroso.');
  const first = page.getByRole('article').first();
  const name = (await first.getAttribute('aria-label'))!;
  await first.getByRole('button', { name: 'Série 1 feita' }).click();
  await page.getByRole('button', { name: 'Pular' }).click();
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar assim' }).click();

  // Y26: uma série só no primeiro; os outros ficaram de fora
  const diff = page.getByRole('region', { name: 'Diferente do plano' });
  await expect(diff).toBeVisible();
  const sets = diff.getByRole("checkbox", { name: `${name}: ` });
  await expect(sets).toBeVisible();
  await expect(diff.getByRole('checkbox', { name: /ficou de fora\. Tirar do plano$/ }).first()).toBeVisible();
  await expect(diff.getByRole('button', { name: 'Marque o que levar ao plano' })).toBeDisabled();
  await sets.check();
  await page.screenshot({ path: 'test-results/diferente-do-plano.png' });
  await diff.getByRole('button', { name: 'Levar ao plano (1)' }).click();
  await expect(diff.getByText('No plano', { exact: true })).toHaveCount(1);
  await expect(diff.getByRole('checkbox', { name: /ficou de fora/ }).first()).not.toBeChecked();
  expect(errors).toEqual([]);
});

test('Y27, Y29, Y30 e Y31: registrar pelo dia do calendário, medidas no Início, principais e copiar exercício', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 11, 7, 10));
  await page.goto('/');

  // Y29: sem medidas, o cartão não aparece; com medidas, aparece e leva às Metas
  await expect(page.getByRole('region', { name: 'Medidas', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Progresso', exact: true }).click();
  await page.getByRole('tab', { name: 'Metas' }).click();
  await page.getByRole('region', { name: 'Medidas do corpo' }).getByRole('button', { name: '+ Registrar' }).click();
  await page.getByRole('textbox', { name: 'Cintura em cm' }).fill('84');
  await page.getByRole('textbox', { name: 'Braço em cm' }).fill('36,5');
  await page.getByRole('dialog', { name: 'Medidas de hoje' }).getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  const card = page.getByRole('region', { name: 'Medidas', exact: true });
  await expect(card).toContainText('Cintura');
  await expect(card).toContainText('36,5 cm');
  await card.getByRole('button', { name: 'Medidas: ver todas' }).click();
  await expect(page.getByRole('tab', { name: 'Metas' })).toHaveAttribute('aria-selected', 'true');

  // Y27: dia passado sem treino no calendário abre o registro já com a data
  await page.getByRole('tab', { name: 'Histórico' }).click();
  await page.getByRole('button', { name: '+ Registrar treino passado' }).click();
  await page.getByRole('dialog', { name: 'Registrar treino passado' }).getByLabel('Data').fill('2026-12-04');
  await page.getByLabel('Exercícios, um por linha').fill('Remada curvada 3x10 50');
  await page.getByRole('button', { name: 'Salvar treino (1 exercício)' }).click();
  await page.getByRole('button', { name: 'Calendário', exact: true }).click();
  await page.getByRole('button', { name: '6 de dezembro, sem treino', exact: true }).click();
  await expect(page.getByText('Nenhum treino em', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '+ Registrar treino neste dia' }).click();
  const sheet = page.getByRole('dialog', { name: 'Registrar treino passado' });
  await expect(sheet.getByLabel('Data')).toHaveValue('2026-12-06');
  await sheet.getByLabel('Exercícios, um por linha').fill('Supino reto 3x10 60\nAgachamento 4x8 80');
  await sheet.getByRole('button', { name: 'Salvar treino (2 exercícios)' }).click();
  await expect(page.getByRole('button', { name: /^6 de dezembro, Treino/ })).toBeVisible();

  // Y30: fixar como principal vira atalho
  await page.getByRole('tab', { name: 'Estatísticas' }).click();
  await page.getByRole('button', { name: '☆ Fixar como principal' }).click();
  const chips = page.getByRole('group', { name: 'Exercícios principais' });
  await expect(chips.getByRole('button')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '★ Principal (tocar para soltar)' })).toHaveAttribute('aria-pressed', 'true');

  // Y31: cópia sua de um exercício da biblioteca, com outro nome e o mesmo grupo
  await ppl(page);
  await page.getByRole('button', { name: 'Biblioteca' }).click();
  const lib = page.getByRole('dialog', { name: 'Biblioteca de exercícios' });
  await lib.getByRole('textbox', { name: 'Buscar na biblioteca' }).fill('Supino Reto (Barra)');
  await lib.getByRole('button', { name: /^Supino Reto \(Barra\)/ }).first().click();
  await page.getByRole('button', { name: 'Fazer uma cópia sua' }).click();
  const copy = page.getByRole('dialog', { name: 'Copiar exercício' });
  await expect(copy.getByRole('textbox', { name: 'Nome' })).toHaveValue('Supino Reto (Barra) 2');
  await copy.getByRole('textbox', { name: 'Nome' }).fill('Supino Reto Pegada Aberta');
  await expect(copy.getByRole('combobox', { name: 'Grupo muscular' })).toHaveValue('Peito');
  await copy.getByRole('button', { name: 'Criar' }).click();
  await expect(lib.getByRole('status')).toHaveText('Supino Reto Pegada Aberta criado.');
  await expect(lib.getByText('Peito · Barra · seu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Y32: registrar falta hoje pelo cartão e num dia que ainda vem pela semana', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.clock.setFixedTime(new Date(2026, 11, 7, 10)); // segunda
  await page.goto('/');
  await ppl(page);
  await page.getByRole('button', { name: 'Início', exact: true }).click();

  await page.getByRole('button', { name: 'Hoje não vou treinar: registrar falta' }).click();
  const sheet = page.getByRole('dialog', { name: 'Falta de hoje' });
  await sheet.getByRole('textbox', { name: 'Observação (opcional)' }).fill('gripe');
  await sheet.getByRole('button', { name: 'Doente' }).click();
  await expect(page.getByText('Falta registrada: doente (gripe)')).toBeVisible();

  // feriado na quinta: dia que ainda vem também aceita
  await page.getByRole('button', { name: /^Mais treinos ou falta em .+ 10$/ }).click();
  await page.getByRole('dialog', { name: 'Quinta, 10' }).getByRole('button', { name: 'Feriado' }).click();
  const semana = page.getByLabel('Esta semana');
  await expect(semana.getByRole('listitem', { name: /10, feriado$/ })).toBeVisible();
  await expect(semana.getByRole('listitem', { name: /7, doente, hoje$/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/falta.png' });

  // apagar a falta de hoje
  await page.getByRole('button', { name: 'Mudar' }).click();
  await page.getByRole('dialog', { name: 'Falta de hoje' }).getByRole('button', { name: 'Apagar a falta' }).click();
  await expect(page.getByRole('button', { name: 'Hoje não vou treinar: registrar falta' })).toBeVisible();
  expect(errors).toEqual([]);
});
