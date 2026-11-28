import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { chipTitles, createTask, download, fillEditor, go, rowTitles, state, stop, toastText, withApp } from './helpers.js';

after(stop);

const card = (page, name) => page.locator('[data-preset-card]', { hasText: name });

async function chooseFile(page, trigger, name, content) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger()]);
  await chooser.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
}

test('adicionar os templates a partir da galeria', withApp({}, async (page) => {
  await go(page, 'presets');
  const names = await page.locator('[data-template-card] h3').allTextContents();
  assert.deepEqual(names, ['Semana da criança', 'Limpeza da casa', 'Manutenção de eletrodomésticos', 'Pais recentes: rotinas do bebé']);
  for (const name of names) {
    await page.locator('[data-template-card]', { hasText: name }).getByRole('button', { name: 'Adicionar aos meus presets' }).click();
    await card(page, name).waitFor();
  }
  assert.equal(await toastText(page), '«Pais recentes: rotinas do bebé» adicionado aos seus presets.');
  assert.equal(await page.locator('[data-preset-card]').count(), 5);
  assert.match(await card(page, 'Limpeza da casa').textContent(), /\d+ tarefa\(s\) e subtarefa\(s\) · Ativo/);
  assert.equal(await page.locator('#preset-list .preset-toggle').count(), 5);

  // Adicionar o mesmo template outra vez cria uma cópia distinta.
  await page.locator('[data-template-card]', { hasText: 'Limpeza da casa' }).getByRole('button', { name: 'Adicionar aos meus presets' }).click();
  await card(page, 'Limpeza da casa (2)').waitFor();

  await go(page, 'dia', '2026-12-01');
  const chips = await chipTitles(page, '.cal');
  for (const t of ['Levar à escola', 'Treino de natação', 'Cozinha: limpeza diária', 'Máquina de café › Esvaziar a gaveta de borras e o tabuleiro de pingos']) {
    assert.ok(chips.includes(t), `falta «${t}»`);
  }
  const week = await rowTitles(page, '.sidepanel .panel:nth-child(1)');
  assert.ok(week.includes('Quartos: limpeza › Mudar os lençóis'));
  assert.ok(week.includes('Máquina de lavar loiça › Limpar o filtro do fundo'));
  const month = await rowTitles(page, '.sidepanel .panel:nth-child(2)');
  assert.ok(month.includes('Limpar rodapés, portas e interruptores'));
  assert.ok(month.includes('Ar condicionado › Lavar os filtros da unidade interior'));
}));

test('os templates trazem fichas com instruções, materiais e subtarefas', withApp({ templates: ['eletro'] }, async (page) => {
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Máquina de café', exact: true }).click();
  const s = page.locator('dialog.dialog-sheet');
  assert.equal(await s.locator('[data-sub]').count(), 6);
  assert.ok((await s.locator('.materials li').allTextContents()).includes('Descalcificante próprio'));
  assert.match(await s.textContent(), /manual do fabricante/);
  await s.locator('[data-sub]', { hasText: 'Correr um ciclo de descalcificação' }).locator('.linklike').click();
  assert.match(await s.textContent(), /Encher o depósito com água e descalcificante/);
  assert.match(await s.locator('.tags').textContent(), /A cada 2 meses \(lista do mês\)/);
  assert.equal(await s.locator('.next span').count(), 5);
}));

test('criar, editar, desativar e eliminar um preset', withApp({}, async (page) => {
  await go(page, 'presets');
  await page.getByRole('button', { name: 'Novo preset' }).click();
  const d = page.locator('dialog.dialog-small');
  await d.getByRole('button', { name: 'Guardar' }).click();
  assert.equal(await d.count(), 1, 'sem nome não guarda');
  await d.locator('[name=name]').fill('Casa de férias');
  await d.locator('[name=description]').fill('Tarefas de abertura e fecho da casa');
  await d.locator('.palette label').nth(4).click();
  await d.getByRole('button', { name: 'Guardar' }).click();
  assert.equal(await toastText(page), 'Preset guardado.');
  assert.match(await card(page, 'Casa de férias').textContent(), /Tarefas de abertura e fecho da casa/);
  const saved = (await state(page)).presets.find((p) => p.name === 'Casa de férias');
  assert.equal(saved.color, '#33b679');
  assert.equal(saved.active, true);

  await createTask(page, { title: 'Abrir a água', preset: 'Casa de férias', kind: 'once', scope: 'day', date: '2026-12-01' });
  await card(page, 'Casa de férias').getByRole('button', { name: 'Editar' }).click();
  assert.equal(await d.locator('[name=name]').inputValue(), 'Casa de férias');
  await d.locator('[name=name]').fill('Casa da praia');
  await d.getByRole('button', { name: 'Guardar' }).click();
  assert.equal(await page.locator('#preset-list .name').nth(1).textContent(), 'Casa da praia');

  await card(page, 'Casa da praia').locator('.switch input').uncheck();
  assert.match(await card(page, 'Casa da praia').textContent(), /Desativado/);
  await go(page, 'dia', '2026-12-01');
  assert.deepEqual(await chipTitles(page, '.cal'), []);
  await go(page, 'tarefas');
  assert.match(await page.locator('.tgroup', { hasText: 'Casa da praia' }).textContent(), /Preset desativado/);

  await go(page, 'presets');
  await card(page, 'Casa da praia').getByRole('button', { name: 'Eliminar' }).click();
  assert.match(await d.textContent(), /Eliminar «Casa da praia» e as suas 1 tarefa\(s\)\?/);
  await d.getByRole('button', { name: 'Eliminar' }).click();
  assert.equal(await page.locator('[data-preset-card]').count(), 1);
  assert.equal((await state(page)).tasks.length, 0);
}));

test('exportar um preset e importá-lo de novo, com subtarefas, conexas e anexos', withApp({ templates: ['crianca'] }, async (page) => {
  // Acrescenta um anexo a uma tarefa do preset.
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Editar Treino de natação' }).click();
  await page.locator('#attachment-input').setInputFiles({ name: 'horario-piscina.txt', mimeType: 'text/plain', buffer: Buffer.from('Terças e quintas, 17h45') });
  await page.locator('#attachment-list li').waitFor();
  await fillEditor(page, {});

  await go(page, 'presets');
  const file = await download(page, () => card(page, 'Semana da criança').getByRole('button', { name: 'Exportar' }).click());
  assert.equal(file.name, 'preset-semana-da-crianca.json');
  const data = JSON.parse(file.text);
  assert.equal(data.format, 'organizador-preset');
  assert.equal(data.preset.name, 'Semana da criança');
  assert.equal(data.files.length, 1);
  assert.ok(data.tasks.length > 30);
  const before = (await state(page)).tasks.length;

  // Elimina e volta a importar.
  await card(page, 'Semana da criança').getByRole('button', { name: 'Eliminar' }).click();
  await page.locator('dialog.dialog-small').getByRole('button', { name: 'Eliminar' }).click();
  assert.equal((await state(page)).tasks.length, 0);
  await chooseFile(page, () => page.getByRole('button', { name: 'Importar preset' }).click(), file.name, file.text);
  await card(page, 'Semana da criança').waitFor();
  assert.equal(await toastText(page), 'Preset «Semana da criança» importado.');
  const st = await state(page);
  assert.equal(st.tasks.length, before);
  const bag = st.tasks.find((t) => t.title === 'Preparar a mochila da escola');
  const swim = st.tasks.find((t) => t.title === 'Treino de natação');
  assert.equal(swim.related[0].targetId, bag.id, 'as ligações entre tarefas são refeitas');
  assert.equal(st.tasks.filter((t) => t.parentId === bag.id).length, 6);

  // O anexo veio dentro do ficheiro.
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Treino de natação', exact: true }).click();
  const doc = await download(page, () => page.locator('dialog.dialog-sheet').getByRole('button', { name: /horario-piscina\.txt/ }).click());
  assert.equal(doc.text, 'Terças e quintas, 17h45');

  // E a tarefa conexa continua a funcionar no calendário.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.organizador.ui.listScope = 'day'; });
  await go(page, 'lista', '2026-12-01');
  assert.equal(await page.locator('.row', { hasText: 'Preparar a mochila da escola' }).locator('.child.rel').count(), 1);
}));

test('importar ficheiros inválidos mostra um erro e não altera nada', withApp({}, async (page) => {
  await go(page, 'presets');
  const importBtn = page.getByRole('button', { name: 'Importar preset' });
  await chooseFile(page, () => importBtn.click(), 'lixo.json', 'isto não é json');
  assert.equal(await toastText(page), 'O ficheiro não é JSON válido.');
  await chooseFile(page, () => importBtn.click(), 'outro.json', JSON.stringify({ qualquer: 'coisa' }));
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('preset válido'));
  await chooseFile(page, () => importBtn.click(), 'mau.json', JSON.stringify({ format: 'organizador-preset', preset: { name: 'X' }, tasks: [{ id: 'a', title: 'A', parentId: 'nao-existe' }] }));
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('não tem tarefa principal'));
  assert.equal(await page.locator('[data-preset-card]').count(), 1);
}));

test('categorias: criar, mudar cor e símbolo, renomear e eliminar', withApp({}, async (page) => {
  await go(page, 'definicoes');
  await page.getByLabel('Nome da nova categoria').fill('Jardim');
  await page.getByRole('button', { name: 'Adicionar categoria' }).click();
  const row = page.locator('[data-cat-row]', { has: page.locator('input[value="Jardim"]') });
  await row.waitFor();
  await createTask(page, { title: 'Regar', category: 'Jardim', kind: 'once', scope: 'day', date: '2026-12-01' });
  assert.match(await row.textContent(), /1 tarefa\(s\)/);

  await row.locator('input[type=color]').fill('#123456');
  await page.locator('[data-cat-row]').nth(1).locator('select').selectOption('★');
  await page.locator('[data-cat-row]').nth(1).locator('input[type=text]').fill('Exterior');
  await page.locator('[data-cat-row]').nth(1).locator('input[type=text]').blur();
  const cat = (await state(page)).categories[1];
  assert.deepEqual([cat.name, cat.color, cat.shape], ['Exterior', '#123456', '★']);

  await go(page, 'dia', '2026-12-01');
  const bg = await page.locator('.chip').evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.equal(bg, 'rgb(18, 52, 86)', 'a cor da categoria é a cor da tarefa no calendário');

  await go(page, 'definicoes');
  await page.getByRole('button', { name: 'Eliminar categoria Exterior' }).click();
  await page.locator('dialog.dialog-small').getByRole('button', { name: 'Eliminar' }).click();
  const st = await state(page);
  assert.equal(st.categories.length, 1);
  assert.equal(st.tasks[0].categoryId, null);
}));

test('cópia de segurança: exportar, apagar tudo e importar', withApp({ templates: ['limpeza'] }, async (page) => {
  await createTask(page, { title: 'Tarefa minha', kind: 'once', scope: 'day', date: '2026-12-01' });
  await page.evaluate(() => { window.organizador.ui.listScope = 'day'; });
  await go(page, 'lista', '2026-12-01');
  await page.getByLabel('Concluir: Tarefa minha').check();
  const before = await state(page);

  await go(page, 'definicoes');
  const file = await download(page, () => page.getByRole('button', { name: 'Exportar tudo' }).click());
  assert.equal(file.name, 'organizador-copia-2026-12-01.json');
  assert.equal(JSON.parse(file.text).format, 'organizador-backup');

  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  const d = page.locator('dialog.dialog-small');
  await d.getByRole('button', { name: 'Cancelar' }).click();
  assert.equal((await state(page)).tasks.length, before.tasks.length, 'cancelar não apaga');
  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  await d.getByRole('button', { name: 'Apagar tudo' }).click();
  await page.waitForFunction(() => window.organizador.store.state.tasks.length === 0);
  assert.equal((await state(page)).presets.length, 1);

  await chooseFile(page, () => page.getByRole('button', { name: 'Importar cópia' }).click(), file.name, file.text);
  await d.getByRole('button', { name: 'Substituir' }).click();
  await page.waitForFunction((n) => window.organizador.store.state.tasks.length === n, before.tasks.length);
  assert.deepEqual(await state(page), before);

  // Um preset não é aceite como cópia de segurança.
  await chooseFile(page, () => page.getByRole('button', { name: 'Importar cópia' }).click(), 'p.json', JSON.stringify({ format: 'organizador-preset' }));
  await d.getByRole('button', { name: 'Substituir' }).click();
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('cópia de segurança válida'));
  assert.equal((await state(page)).tasks.length, before.tasks.length);
}));
