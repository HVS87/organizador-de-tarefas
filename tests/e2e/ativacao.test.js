import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { chipTitles, createTask, go, rowTitles, state, stop, taskByTitle, toastText, withApp } from './helpers.js';

after(stop);

const sheet = (page) => page.locator('dialog.dialog-sheet');
const dialog = (page) => page.locator('dialog.dialog-small');
const dayList = async (page, date) => {
  await page.evaluate(() => { window.organizador.ui.listScope = 'day'; });
  await go(page, 'lista', date);
  return rowTitles(page);
};
const showOff = (page, on) => page.locator('#show-off').setChecked(on);

async function seed(page) {
  await createTask(page, { title: 'Aspirar', kind: 'recurring', scope: 'day', freq: 'daily', start: '2026-11-01', subtasks: ['Sala', 'Quartos'] });
  await createTask(page, { title: 'Loiça', kind: 'recurring', scope: 'day', freq: 'daily', start: '2026-11-01' });
}

test('desativar só num dia, sem eliminar', withApp({}, async (page) => {
  await seed(page);
  await dayList(page, '2026-12-02');
  await page.getByRole('button', { name: 'Desativar Aspirar' }).click();
  const d = dialog(page);
  assert.match(await d.textContent(), /«Aspirar» deixa de aparecer nas listas e no calendário, sem ser eliminada/);
  assert.equal(await d.getByLabel('Só em quarta-feira, 2 de dezembro de 2026').isChecked(), true);
  assert.equal(await d.locator('[name=from]').isVisible(), false);
  await d.getByRole('button', { name: 'Desativar' }).click();
  assert.match(await toastText(page), /Desativada/);

  assert.deepEqual(await rowTitles(page), ['Loiça']);
  assert.deepEqual(await dayList(page, '2026-12-01'), ['Aspirar', 'Loiça']);
  assert.deepEqual(await dayList(page, '2026-12-03'), ['Aspirar', 'Loiça']);
  assert.equal((await state(page)).tasks.length, 4, 'nada foi eliminado');

  // No calendário desaparece só nesse dia.
  await go(page, 'semana');
  const perDay = await page.locator('.allday-cell').evaluateAll((els) => els.map((e) => e.querySelectorAll('.chip').length));
  assert.deepEqual(perDay, [2, 2, 1, 2, 2, 2, 2]);
}));

test('mostrar desativadas e reativar uma ocorrência', withApp({}, async (page) => {
  await seed(page);
  const t = await taskByTitle(page, 'Aspirar');
  await page.evaluate((id) => window.organizador.store.setSkip(id, '2026-12-02', true), t.id);
  await showOff(page, true);
  assert.deepEqual(await dayList(page, '2026-12-02'), ['Aspirar', 'Loiça']);
  const row = page.locator('.row.off');
  assert.equal(await row.count(), 1);
  assert.match(await row.textContent(), /desativada/);
  assert.equal(await row.locator('input[type=checkbox]').first().isDisabled(), true);
  assert.equal(await page.locator('#progress-text').textContent(), '0/1', 'as desativadas não contam para o progresso');

  await go(page, 'semana');
  assert.equal(await page.locator('.allday-cell').nth(2).locator('.chip.off').count(), 1);
  await page.locator('.chip.off').click();
  assert.match(await sheet(page).locator('.occ-bar').textContent(), /Desativada nesta ocorrência/);
  await sheet(page).getByRole('button', { name: 'Reativar' }).first().click();
  assert.equal(await toastText(page), 'Reativada.');
  assert.equal(await sheet(page).locator('.occ-bar.off').count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.chip.off').count(), 0);

  await showOff(page, false);
  await page.reload();
  await page.waitForSelector('#main[data-view]');
  assert.equal(await page.locator('#show-off').isChecked(), false);
}));

test('desativar durante um período, até uma data', withApp({}, async (page) => {
  await seed(page);
  await dayList(page, '2026-12-02');
  await page.getByRole('button', { name: 'Desativar Aspirar' }).click();
  const d = dialog(page);
  await d.getByLabel('Durante um período, até uma data').check();
  assert.equal(await d.locator('[name=from]').inputValue(), '2026-12-02');
  assert.equal(await d.locator('[name=until]').inputValue(), '2026-12-08');
  await d.locator('[name=until]').fill('2026-12-04');
  await d.getByRole('button', { name: 'Desativar' }).click();

  assert.deepEqual(await dayList(page, '2026-12-01'), ['Aspirar', 'Loiça']);
  for (const day of ['2026-12-02', '2026-12-03', '2026-12-04']) assert.deepEqual(await dayList(page, day), ['Loiça'], day);
  assert.deepEqual(await dayList(page, '2026-12-05'), ['Aspirar', 'Loiça']);

  // A ficha lista a desativação e permite removê-la.
  await page.locator('.row-main', { hasText: 'Aspirar' }).click();
  assert.match(await sheet(page).textContent(), /Desativada de 02\/12\/2026 a 04\/12\/2026/);
  await sheet(page).getByRole('button', { name: 'Remover desativação' }).click();
  await page.keyboard.press('Escape');
  assert.deepEqual(await dayList(page, '2026-12-03'), ['Aspirar', 'Loiça']);
}));

test('validação das datas ao desativar', withApp({}, async (page) => {
  await seed(page);
  await dayList(page, '2026-12-02');
  await page.getByRole('button', { name: 'Desativar Aspirar' }).click();
  const d = dialog(page);
  await d.getByLabel('Durante um período, até uma data').check();
  await d.locator('[name=until]').fill('2026-11-20');
  await d.getByRole('button', { name: 'Desativar' }).click();
  assert.match(await toastText(page), /data de fim/);
  assert.equal(await d.count(), 1, 'o diálogo continua aberto');
  await d.getByRole('button', { name: 'Cancelar' }).click();
  assert.equal((await taskByTitle(page, 'Aspirar')).pauses.length, 0);
}));

test('desativar até reativar manualmente, e reativar', withApp({}, async (page) => {
  await seed(page);
  await dayList(page, '2026-12-02');
  await page.getByRole('button', { name: 'Desativar Aspirar' }).click();
  await dialog(page).getByLabel('Até ser reativada manualmente').check();
  assert.equal(await dialog(page).locator('[name=until]').isVisible(), false);
  await dialog(page).getByRole('button', { name: 'Desativar' }).click();

  assert.deepEqual(await dayList(page, '2026-12-01'), ['Aspirar', 'Loiça']);
  assert.deepEqual(await dayList(page, '2026-12-02'), ['Loiça']);
  assert.deepEqual(await dayList(page, '2027-08-15'), ['Loiça']);

  await go(page, 'tarefas');
  const row = page.locator('tr', { hasText: 'Aspirar' }).first();
  assert.equal(await row.locator('.status').textContent(), 'Ativa · pausa a partir de 02/12/2026');

  // Reativar a 10 de dezembro: de 2 a 9 fica desativada, depois volta.
  await showOff(page, true);
  await dayList(page, '2026-12-10');
  await page.getByRole('button', { name: 'Reativar Aspirar' }).click();
  await showOff(page, false);
  assert.deepEqual(await dayList(page, '2026-12-09'), ['Loiça']);
  assert.deepEqual(await dayList(page, '2026-12-10'), ['Aspirar', 'Loiça']);
  assert.deepEqual(await dayList(page, '2027-08-15'), ['Aspirar', 'Loiça']);
}));

test('ativar e desativar a partir da lista de todas as tarefas', withApp({}, async (page) => {
  await seed(page);
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Desativar Loiça' }).click();
  const d = dialog(page);
  assert.equal(await d.locator('input[value=once]').count(), 0, 'sem ocorrência de contexto não há opção pontual');
  assert.equal(await d.locator('[name=from]').inputValue(), '2026-12-01');
  await d.getByLabel('Até ser reativada manualmente').check();
  await d.getByRole('button', { name: 'Desativar' }).click();
  const row = page.locator('tr[data-task-row]', { hasText: 'Loiça' });
  assert.equal(await row.getAttribute('class'), ' off');
  assert.deepEqual(await dayList(page, '2026-12-01'), ['Aspirar']);
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Reativar Loiça' }).click();
  assert.equal(await page.locator('tr[data-task-row]', { hasText: 'Loiça' }).locator('.status').textContent(), 'Ativa');
  assert.deepEqual(await dayList(page, '2026-12-01'), ['Aspirar', 'Loiça']);
}));

test('desativar uma subtarefa, só hoje ou por um período', withApp({}, async (page) => {
  await seed(page);
  await dayList(page, '2026-12-02');
  const subs = () => page.locator('.row', { hasText: 'Aspirar' }).locator('.child-title').allTextContents();
  await page.getByRole('button', { name: 'Desativar Quartos' }).click();
  assert.match(await dialog(page).textContent(), /«Quartos»/);
  await dialog(page).getByRole('button', { name: 'Desativar' }).click();
  assert.deepEqual(await subs(), ['Sala']);
  await dayList(page, '2026-12-03');
  assert.deepEqual(await subs(), ['Sala', 'Quartos']);

  // A partir da ficha, por um período.
  await page.locator('.row-main', { hasText: 'Aspirar' }).click();
  await sheet(page).locator('[data-sub]', { hasText: 'Sala' }).getByRole('button', { name: 'Desativar' }).click();
  await dialog(page).getByLabel('Durante um período, até uma data').check();
  await dialog(page).locator('[name=until]').fill('2026-12-05');
  await dialog(page).getByRole('button', { name: 'Desativar' }).click();
  assert.equal(await sheet(page).locator('[data-sub].off').count(), 1);
  assert.match(await sheet(page).locator('[data-sub].off').textContent(), /Sala.*desativada/);
  await page.keyboard.press('Escape');
  assert.deepEqual(await subs(), ['Quartos']);
  await dayList(page, '2026-12-06');
  assert.deepEqual(await subs(), ['Sala', 'Quartos']);

  await showOff(page, true);
  await dayList(page, '2026-12-04');
  assert.equal(await page.locator('.child.off').count(), 1);
  await page.getByRole('button', { name: 'Reativar Sala' }).click();
  assert.equal(await page.locator('.child.off').count(), 0);
}));

test('desativar a tarefa principal desativa também as suas subtarefas', withApp({ templates: ['eletro'] }, async (page) => {
  const weekTitles = async () => {
    await page.evaluate(() => { window.organizador.ui.listScope = 'week'; });
    await go(page, 'lista', '2026-12-01');
    return rowTitles(page, '[data-section=week]');
  };
  assert.ok((await weekTitles()).some((t) => t.startsWith('Grelhador a gás ›')));
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Desativar Grelhador a gás' }).click();
  await dialog(page).getByLabel('Durante um período, até uma data').check();
  await dialog(page).locator('[name=until]').fill('2027-03-31'); // inverno
  await dialog(page).getByRole('button', { name: 'Desativar' }).click();
  assert.ok(!(await weekTitles()).some((t) => t.startsWith('Grelhador a gás ›')));
  assert.ok((await weekTitles()).some((t) => t.startsWith('Micro-ondas ›')), 'os outros aparelhos continuam');
  await page.evaluate(() => { window.organizador.ui.listScope = 'week'; });
  await go(page, 'lista', '2027-04-06');
  assert.ok((await rowTitles(page, '[data-section=week]')).some((t) => t.startsWith('Grelhador a gás ›')), 'volta depois da data');
}));

test('desativar uma tarefa conexa sem afetar a tarefa de origem', withApp({ templates: ['crianca'] }, async (page) => {
  await dayList(page, '2026-12-01');
  const bag = page.locator('.row', { hasText: 'Preparar a mochila da escola' });
  assert.equal(await bag.locator('.child.rel').count(), 1);
  await bag.locator('.child.rel').getByRole('button', { name: /Desativar/ }).click();
  await dialog(page).getByLabel('Até ser reativada manualmente').check();
  await dialog(page).getByRole('button', { name: 'Desativar' }).click();
  assert.equal(await bag.locator('.child.rel').count(), 0);
  assert.ok((await rowTitles(page)).includes('Treino de natação'));
  await dayList(page, '2026-12-03');
  assert.equal(await page.locator('.row', { hasText: 'Preparar a mochila da escola' }).locator('.child.rel').count(), 0);

  // Reativar na ficha do treino.
  await page.locator('.row-main', { hasText: 'Treino de natação' }).first().click();
  const rel = sheet(page).locator('[data-rel].off');
  assert.equal(await rel.count(), 1);
  await rel.getByRole('button', { name: 'Reativar' }).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.row', { hasText: 'Preparar a mochila da escola' }).locator('.child.rel').count(), 1);
}));

test('desativar tarefas da lista da semana e do mês', withApp({}, async (page) => {
  await createTask(page, { title: 'Mudar lençóis', kind: 'recurring', scope: 'week', start: '2026-11-01' });
  await createTask(page, { title: 'Limpar vidros', kind: 'recurring', scope: 'month', start: '2026-11-01' });
  await go(page, 'dia', '2026-12-02');
  await page.getByRole('button', { name: 'Desativar Mudar lençóis' }).click();
  assert.equal(await dialog(page).getByLabel('Só na semana de 30 nov – 6 dez de 2026').isChecked(), true);
  await dialog(page).getByRole('button', { name: 'Desativar' }).click();
  await page.getByRole('button', { name: 'Desativar Limpar vidros' }).click();
  assert.equal(await dialog(page).getByLabel('Só em dezembro de 2026').isChecked(), true);
  await dialog(page).getByRole('button', { name: 'Desativar' }).click();
  assert.equal(await page.locator('.sidepanel .row').count(), 0);
  await go(page, 'dia', '2026-12-06');
  assert.equal(await page.locator('.sidepanel .row').count(), 0, 'a semana inteira fica desativada');
  await go(page, 'dia', '2026-12-07');
  assert.deepEqual(await rowTitles(page, '.sidepanel'), ['Mudar lençóis']);
  await go(page, 'dia', '2027-01-04');
  assert.deepEqual(await rowTitles(page, '.sidepanel'), ['Mudar lençóis', 'Limpar vidros']);
}));

test('presets: ativar e desativar no menu lateral, vários em simultâneo', withApp({ templates: ['crianca', 'limpeza'] }, async (page) => {
  await go(page, 'dia', '2026-12-01');
  const toggles = page.locator('#preset-list .preset-toggle');
  assert.deepEqual(await toggles.locator('.name').allTextContents(), ['As minhas tarefas', 'Semana da criança', 'Limpeza da casa']);
  const both = await chipTitles(page, '.cal');
  assert.ok(both.includes('Levar à escola') && both.includes('Aspirar a casa'));

  await page.getByLabel('Limpeza da casa').uncheck();
  const kid = await chipTitles(page, '.cal');
  assert.ok(kid.includes('Levar à escola') && !kid.includes('Aspirar a casa'));
  assert.equal((await state(page)).tasks.some((t) => t.title === 'Aspirar a casa'), true, 'as tarefas do preset continuam guardadas');

  await page.getByLabel('Semana da criança').uncheck();
  assert.deepEqual(await chipTitles(page, '.cal'), []);
  await page.reload();
  await page.waitForSelector('#main[data-view]');
  assert.equal(await page.getByLabel('Limpeza da casa').isChecked(), false, 'o estado dos presets é lembrado');
  await page.getByLabel('Limpeza da casa').check();
  assert.ok((await chipTitles(page, '.cal')).includes('Aspirar a casa'));
}));
