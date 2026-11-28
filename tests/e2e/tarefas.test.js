import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  chipTitles, createTask, download, fillEditor, go, rowTitles, state, stop, taskByTitle, toastText, TODAY, withApp,
} from './helpers.js';

after(stop);

const sheet = (page) => page.locator('dialog.dialog-sheet');
const datesOf = async (page, title, from, to) => page.evaluate(async ([t, a, b]) => {
  const { getOccurrences } = await import('./js/engine.js');
  return getOccurrences(window.organizador.store.state, a, b).filter((o) => o.title === t).map((o) => o.key);
}, [title, from, to]);

test('criar uma tarefa pontual com hora e vê-la no calendário', withApp({}, async (page) => {
  await createTask(page, { title: 'Reunião de pais', kind: 'once', scope: 'day', date: '2026-12-02', time: '18:00', duration: 90 });
  assert.equal(await toastText(page), 'Tarefa guardada.');
  const t = await taskByTitle(page, 'Reunião de pais');
  assert.deepEqual(t.schedule, { kind: 'once', scope: 'day', time: '18:00', duration: 90, date: '2026-12-02' });
  assert.deepEqual(await chipTitles(page), ['Reunião de pais']);
  await page.reload();
  await page.waitForSelector('.event');
  assert.deepEqual(await chipTitles(page), ['Reunião de pais'], 'a tarefa persiste depois de recarregar');
}));

test('o editor exige título e dias da semana', withApp({}, async (page) => {
  await page.locator('.sidebar .create').click();
  await page.locator('dialog.dialog-editor').getByRole('button', { name: 'Guardar' }).click();
  assert.equal(await toastText(page), 'Dê um título à tarefa.');
  assert.equal(await page.locator('dialog.dialog-editor').count(), 1);
  await fillEditor(page, { title: 'Sem dias', kind: 'recurring', scope: 'day', freq: 'weekly', weekdays: [], save: false });
  await page.locator('dialog.dialog-editor').getByRole('button', { name: 'Guardar' }).click();
  assert.equal(await toastText(page), 'Escolha pelo menos um dia da semana.');
  await fillEditor(page, { kind: 'recurring', start: '2026-12-10', end: '2026-12-01', weekdays: [1], save: false });
  await page.locator('dialog.dialog-editor').getByRole('button', { name: 'Guardar' }).click();
  assert.match(await toastText(page), /data de fim/);
  await page.locator('dialog.dialog-editor').getByRole('button', { name: 'Cancelar' }).click();
  assert.equal((await state(page)).tasks.length, 0);
}));

test('o editor mostra apenas os campos relevantes', withApp({}, async (page) => {
  await page.locator('.sidebar .create').click();
  const form = page.locator('dialog.dialog-editor form');
  const visible = (name) => form.locator(`[name=${name}]`).first().isVisible();
  assert.equal(await visible('date'), true);
  assert.equal(await visible('freq'), false);
  assert.equal(await form.locator('[name=date]').inputValue(), TODAY);
  await form.locator('[name=kind]').selectOption('recurring');
  assert.equal(await visible('date'), false);
  assert.equal(await visible('freq'), true);
  assert.equal(await form.locator('.weekdays').isVisible(), true);
  assert.equal(await form.locator('[data-unit]').textContent(), 'semana(s)');
  await form.locator('[name=freq]').selectOption('monthly');
  assert.equal(await form.locator('.weekdays').isVisible(), false);
  assert.equal(await visible('nth'), true);
  assert.equal(await form.locator('[data-unit]').textContent(), 'mês(es)');
  await form.locator('[name=freq]').selectOption('daily');
  assert.equal(await form.locator('[data-unit]').textContent(), 'dia(s)');
  await form.locator('[name=scope]').selectOption('week');
  assert.equal(await visible('freq'), false);
  assert.equal(await visible('time'), false);
  assert.equal(await form.locator('[data-unit]').textContent(), 'semana(s)');
  await form.locator('[name=scope]').selectOption('month');
  assert.equal(await form.locator('[data-unit]').textContent(), 'mês(es)');
  await form.locator('[name=kind]').selectOption('none');
  assert.equal(await visible('scope'), false);
  assert.equal(await visible('start'), false);
  await page.keyboard.press('Escape');
}));

test('recorrência diária, de dois em dois dias, com data de fim', withApp({}, async (page) => {
  await createTask(page, { title: 'Regar', kind: 'recurring', scope: 'day', freq: 'daily', interval: 2, start: '2026-12-01', end: '2026-12-08' });
  assert.deepEqual(await datesOf(page, 'Regar', '2026-11-25', '2026-12-31'), ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07']);
}));

test('recorrência semanal em dias escolhidos', withApp({}, async (page) => {
  await createTask(page, { title: 'Natação', kind: 'recurring', scope: 'day', freq: 'weekly', weekdays: [2, 4], time: '17:45', duration: 60, start: '2026-12-01' });
  assert.deepEqual(await datesOf(page, 'Natação', '2026-11-30', '2026-12-13'), ['2026-12-01', '2026-12-03', '2026-12-08', '2026-12-10']);
  const cols = await page.locator('.daycol').evaluateAll((els) => els.map((e) => e.querySelectorAll('.event').length));
  assert.deepEqual(cols, [0, 1, 0, 1, 0, 0, 0]);
  const t = await taskByTitle(page, 'Natação');
  assert.deepEqual(t.schedule.weekdays, [2, 4]);
}));

test('recorrência mensal em dia certo e na 1.ª segunda-feira do mês', withApp({}, async (page) => {
  await createTask(page, { title: 'Pagar renda', kind: 'recurring', scope: 'day', freq: 'monthly', monthMode: 'day', monthDay: 8, start: '2026-12-01' });
  await createTask(page, { title: 'Reunião de condomínio', kind: 'recurring', scope: 'day', freq: 'monthly', monthMode: 'nth', nth: 1, nthWeekday: 1, start: '2026-12-01' });
  await createTask(page, { title: 'Fecho do mês', kind: 'recurring', scope: 'day', freq: 'monthly', monthMode: 'day', monthDay: -1, start: '2026-12-01' });
  await createTask(page, { title: 'Jantar', kind: 'recurring', scope: 'day', freq: 'monthly', monthMode: 'nth', nth: -1, nthWeekday: 5, start: '2026-12-01' });
  assert.deepEqual(await datesOf(page, 'Pagar renda', '2026-12-01', '2027-02-28'), ['2026-12-08', '2027-01-08', '2027-02-08']);
  assert.deepEqual(await datesOf(page, 'Reunião de condomínio', '2026-12-01', '2027-02-28'), ['2026-12-07', '2027-01-04', '2027-02-01']);
  assert.deepEqual(await datesOf(page, 'Fecho do mês', '2026-12-01', '2027-02-28'), ['2026-12-31', '2027-01-31', '2027-02-28']);
  assert.deepEqual(await datesOf(page, 'Jantar', '2026-12-01', '2027-01-31'), ['2026-12-25', '2027-01-29']);
  await go(page, 'tarefas');
  const text = await page.locator('.ttable').textContent();
  assert.match(text, /Mensal: dia 8/);
  assert.match(text, /Mensal: 1\.ª segunda-feira/);
  assert.match(text, /Mensal: último dia/);
  assert.match(text, /Mensal: última sexta-feira/);
}));

test('recorrência anual e listas da semana e do mês com intervalo', withApp({}, async (page) => {
  await createTask(page, { title: 'Aniversário', kind: 'recurring', scope: 'day', freq: 'yearly', start: '2026-12-12' });
  await createTask(page, { title: 'Lavar tapetes', kind: 'recurring', scope: 'week', interval: 2, start: '2026-12-01' });
  await createTask(page, { title: 'Limpeza trimestral', kind: 'recurring', scope: 'month', interval: 3, start: '2026-12-01' });
  await createTask(page, { title: 'Compras de Natal', kind: 'once', scope: 'week', date: '2026-12-16' });
  assert.deepEqual(await datesOf(page, 'Aniversário', '2026-12-01', '2028-12-31'), ['2026-12-12', '2027-12-12', '2028-12-12']);
  assert.deepEqual(await datesOf(page, 'Lavar tapetes', '2026-12-01', '2026-12-31'), ['2026-11-30', '2026-12-14', '2026-12-28']);
  assert.deepEqual(await datesOf(page, 'Limpeza trimestral', '2026-12-01', '2027-06-30'), ['2026-12-01', '2027-03-01', '2027-06-01']);
  assert.deepEqual(await datesOf(page, 'Compras de Natal', '2026-12-01', '2026-12-31'), ['2026-12-14']);
}));

test('clicar na grelha cria uma tarefa nesse dia e hora', withApp({}, async (page) => {
  const col = page.locator('.daycol').nth(4);
  await col.scrollIntoViewIfNeeded();
  const box = await col.boundingBox();
  const top = await col.evaluate((el) => el.getBoundingClientRect().top);
  await page.mouse.click(box.x + box.width / 2, top + 10 * 48 + 30);
  const form = page.locator('dialog.dialog-editor form');
  assert.equal(await form.locator('[name=date]').inputValue(), '2026-12-04');
  assert.equal(await form.locator('[name=time]').inputValue(), '10:30');
  await fillEditor(page, { title: 'Café com a Ana' });
  assert.equal((await taskByTitle(page, 'Café com a Ana')).schedule.time, '10:30');

  await page.locator('.allday-cell').nth(5).click({ position: { x: 20, y: 2 } });
  assert.equal(await form.locator('[name=date]').inputValue(), '2026-12-05');
  assert.equal(await form.locator('[name=time]').inputValue(), '');
  await page.keyboard.press('Escape');

  await go(page, 'mes');
  await page.locator('.mcell[data-date="2026-12-20"]').click({ position: { x: 10, y: 60 } });
  assert.equal(await form.locator('[name=date]').inputValue(), '2026-12-20');
  await page.keyboard.press('Escape');
}));

test('ficha completa: categoria, materiais, descrição, vídeos, links, anexos e notas', withApp({}, async (page) => {
  await go(page, 'definicoes');
  await page.getByLabel('Nome da nova categoria').fill('Eletrodomésticos');
  await page.getByRole('button', { name: 'Adicionar categoria' }).click();

  await page.locator('.sidebar .create').click();
  await fillEditor(page, {
    title: 'Manutenção da máquina do café',
    category: 'Eletrodomésticos',
    kind: 'none',
    description: 'Seguir o manual.\nNunca usar vinagre.',
    materials: 'Descalcificante\nPano macio\n\nEscovilhão',
    notes: 'Comprar pastilhas em janeiro',
    links: [{ label: 'Manual do fabricante', url: 'https://exemplo.pt/manual.pdf' }, { label: 'Perigoso', url: 'javascript:alert(1)' }],
    videos: [{ label: 'Como descalcificar', url: 'https://www.youtube.com/watch?v=abc123XYZ_-' }, { label: 'Vídeo do fabricante', url: 'https://exemplo.pt/videos/limpeza' }],
    subtasks: ['Lavar o depósito', 'Limpar o bico de vapor'],
    save: false,
  });
  await page.locator('#attachment-input').setInputFiles([
    { name: 'manual.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 manual de teste') },
    { name: 'guia.txt', mimeType: 'text/plain', buffer: Buffer.from('Guia rápido') },
  ]);
  await page.locator('#attachment-list li').nth(1).waitFor();
  await page.getByRole('button', { name: 'Remover guia.txt' }).click();
  assert.equal(await page.locator('#attachment-list li').count(), 1);
  await page.locator('dialog.dialog-editor').getByRole('button', { name: 'Guardar' }).click();
  await page.locator('dialog.dialog-editor').waitFor({ state: 'detached' });

  const t = await taskByTitle(page, 'Manutenção da máquina do café');
  assert.deepEqual(t.materials, ['Descalcificante', 'Pano macio', 'Escovilhão']);
  assert.equal(t.attachments.length, 1);
  assert.equal(t.attachments[0].name, 'manual.pdf');
  assert.equal((await state(page)).tasks.filter((x) => x.parentId === t.id).length, 2);

  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Manutenção da máquina do café', exact: true }).click();
  const s = sheet(page);
  assert.equal(await s.locator('#sheet-title').textContent(), 'Manutenção da máquina do café');
  const tags = await s.locator('.tags').textContent();
  assert.match(tags, /Eletrodomésticos/);
  assert.match(tags, /As minhas tarefas/);
  assert.match(tags, /Sem agendamento/);
  assert.equal(await s.locator('.fsec .text').first().innerHTML(), 'Seguir o manual.<br>Nunca usar vinagre.');
  assert.deepEqual(await s.locator('.materials li').allTextContents(), ['Descalcificante', 'Pano macio', 'Escovilhão']);
  assert.deepEqual(await s.locator('[data-sub] .linklike').evaluateAll((els) => els.map((e) => e.firstChild.textContent)), ['Lavar o depósito', 'Limpar o bico de vapor']);
  assert.equal(await s.locator('.video iframe').getAttribute('src'), 'https://www.youtube-nocookie.com/embed/abc123XYZ_-');
  assert.equal(await s.getByRole('link', { name: 'Vídeo do fabricante' }).getAttribute('href'), 'https://exemplo.pt/videos/limpeza');
  const manual = s.getByRole('link', { name: 'Manual do fabricante' });
  assert.equal(await manual.getAttribute('href'), 'https://exemplo.pt/manual.pdf');
  assert.equal(await manual.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await s.locator('a[href^="javascript"]').count(), 0, 'endereços perigosos não viram ligações');
  assert.match(await s.textContent(), /Comprar pastilhas em janeiro/);

  const file = await download(page, () => s.getByRole('button', { name: /manual\.pdf/ }).click());
  assert.equal(file.name, 'manual.pdf');
  assert.equal(file.text, '%PDF-1.4 manual de teste');

  // O anexo sobrevive a recarregar a página.
  await page.reload();
  await page.waitForSelector('#main[data-view]');
  await page.getByRole('button', { name: 'Manutenção da máquina do café', exact: true }).click();
  const again = await download(page, () => sheet(page).getByRole('button', { name: /manual\.pdf/ }).click());
  assert.equal(again.text, '%PDF-1.4 manual de teste');
}));

test('texto introduzido pelo utilizador nunca é interpretado como HTML', withApp({}, async (page) => {
  const evil = '<img src=x onerror="window.__xss=1">';
  await createTask(page, { title: evil, kind: 'once', scope: 'day', date: TODAY, description: evil, materials: evil, notes: evil, subtasks: [evil], related: [{ text: evil }] });
  for (const view of ['dia', 'semana', 'mes', 'lista', 'tarefas']) await go(page, view);
  await page.getByRole('button', { name: evil }).first().click();
  await sheet(page).waitFor();
  assert.equal(await sheet(page).locator('#sheet-title').textContent(), evil);
  await sheet(page).getByRole('button', { name: 'Imprimir ficha' }).click();
  await page.locator('dialog.dialog-print .paper').waitFor();
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.equal(await page.locator('img[src="x"]').count(), 0);
}));

test('editar uma tarefa atualiza o calendário e a ficha', withApp({}, async (page) => {
  await createTask(page, { title: 'Ginásio', kind: 'recurring', scope: 'day', freq: 'weekly', weekdays: [1], time: '07:00', start: '2026-11-30' });
  await page.locator('.event').first().click();
  await sheet(page).getByRole('button', { name: 'Editar' }).click();
  const form = page.locator('dialog.dialog-editor form');
  assert.equal(await form.locator('[name=title]').inputValue(), 'Ginásio');
  assert.equal(await form.locator('[name=freq]').inputValue(), 'weekly');
  assert.equal(await form.locator('input[name=wd]:checked').count(), 1);
  assert.equal(await form.locator('[name=time]').inputValue(), '07:00');
  await fillEditor(page, { title: 'Ginásio (musculação)', weekdays: [1, 3, 5], time: '19:00' });
  assert.equal(await sheet(page).locator('#sheet-title').textContent(), 'Ginásio (musculação)', 'a ficha aberta reflete a edição');
  assert.match(await sheet(page).locator('.tags').textContent(), /Semanal: seg, qua, sex às 19:00/);
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.locator('.daycol').evaluateAll((els) => els.map((e) => e.querySelectorAll('.event').length)), [1, 0, 1, 0, 1, 0, 0]);
  assert.equal((await state(page)).tasks.length, 1);
}));

test('subtarefas: acompanhar a principal ou ter periodicidade própria', withApp({}, async (page) => {
  await createTask(page, { title: 'Máquina do café', kind: 'recurring', scope: 'day', freq: 'weekly', weekdays: [2], start: '2026-12-01', subtasks: ['Esvaziar borras', 'Lavar depósito'] });
  await go(page, 'lista');
  await page.locator('.listpage .segmented').getByRole('tab', { name: 'Dia' }).click();
  assert.deepEqual(await page.locator('.row .child-title').allTextContents(), ['Esvaziar borras', 'Lavar depósito']);

  // Nova subtarefa com periodicidade própria, criada a partir da ficha.
  await page.locator('.row-main').first().click();
  await sheet(page).getByRole('button', { name: 'Adicionar subtarefa' }).click();
  const form = page.locator('dialog.dialog-editor form');
  assert.match(await form.textContent(), /Subtarefa de «Máquina do café»/);
  assert.equal(await form.locator('[name=kind]').inputValue(), 'inherit');
  assert.equal(await form.locator('[name=presetId]').count(), 0);
  await fillEditor(page, { title: 'Descalcificar', kind: 'recurring', scope: 'month', interval: 2, start: '2026-12-01', description: 'Usar o programa de descalcificação.' });
  const subs = sheet(page).locator('[data-sub]');
  assert.equal(await subs.count(), 3);
  assert.match(await subs.nth(2).textContent(), /Descalcificar.*A cada 2 meses \(lista do mês\)/);
  await page.keyboard.press('Escape');

  assert.deepEqual(await page.locator('.row .child-title').allTextContents(), ['Esvaziar borras', 'Lavar depósito']);
  assert.deepEqual(await rowTitles(page, '[data-section=month]'), ['Máquina do café › Descalcificar']);

  // Abrir a subtarefa a partir da principal e voltar.
  await page.locator('.row-main').first().click();
  await subs.nth(2).locator('.linklike').click();
  assert.equal(await sheet(page).locator('#sheet-title').textContent(), 'Descalcificar');
  assert.equal(await sheet(page).count(), 1, 'só uma ficha aberta de cada vez');
  assert.match(await sheet(page).textContent(), /Usar o programa de descalcificação/);
  await sheet(page).locator('.crumb').click();
  assert.equal(await sheet(page).locator('#sheet-title').textContent(), 'Máquina do café');

  // Renomear e remover subtarefas no editor da principal.
  await sheet(page).getByRole('button', { name: 'Editar', exact: true }).click();
  await form.locator('#rows-sub [name=subTitle]').first().fill('Esvaziar as borras');
  await form.locator('#rows-sub [data-row=sub]').nth(1).getByRole('button', { name: 'Remover subtarefa' }).click();
  await fillEditor(page, {});
  await page.keyboard.press('Escape');
  const all = (await state(page)).tasks;
  assert.deepEqual(all.filter((t) => t.parentId).map((t) => t.title).sort(), ['Descalcificar', 'Esvaziar as borras']);
}));

test('tarefas conexas: o treino acrescenta o equipamento à mochila dessa manhã', withApp({}, async (page) => {
  await createTask(page, { title: 'Preparar a mochila', kind: 'recurring', scope: 'day', freq: 'weekly', weekdays: [1, 2, 3, 4, 5], time: '07:50', start: '2026-11-30' });
  await createTask(page, {
    title: 'Treino de natação', kind: 'recurring', scope: 'day', freq: 'weekly', weekdays: [2, 4], time: '17:45', start: '2026-11-30',
    related: [
      { text: 'Incluir o equipamento de natação', target: 'Preparar a mochila', offset: 0 },
      { text: 'Lavar o fato de banho', offset: 1 },
      { text: 'Carregar o cartão da piscina', offset: -1 },
    ],
  });
  await go(page, 'lista', '2026-12-01');
  await page.locator('.listpage .segmented').getByRole('tab', { name: 'Dia' }).click();
  const bag = page.locator('.row', { hasText: 'Preparar a mochila' });
  assert.deepEqual(await bag.locator('.child.rel .child-title').allTextContents(), ['Incluir o equipamento de natação (Treino de natação)']);
  assert.deepEqual(await rowTitles(page), ['Preparar a mochila', 'Treino de natação']);

  await go(page, 'lista', '2026-12-02'); // quarta: sem treino, mas com as conexas desfasadas
  assert.equal(await page.locator('.row', { hasText: 'Preparar a mochila' }).locator('.child').count(), 0);
  assert.deepEqual(await rowTitles(page, '[data-section=day]'), ['Carregar o cartão da piscina (Treino de natação)', 'Lavar o fato de banho (Treino de natação)']);

  // A ficha mostra as ligações nos dois sentidos.
  await go(page, 'lista', '2026-12-01');
  await page.locator('.row-main', { hasText: 'Treino de natação' }).click();
  const text = await sheet(page).textContent();
  assert.match(text, /Incluir o equipamento de natação.*Junto com «Preparar a mochila», no mesmo dia/);
  assert.match(text, /Lavar o fato de banho.*Tarefa independente, no dia seguinte/);
  await page.keyboard.press('Escape');
  await page.locator('.row-main', { hasText: 'Preparar a mochila' }).click();
  assert.match(await sheet(page).textContent(), /Recebe tarefas conexas de.*Treino de natação.*Incluir o equipamento de natação/);
  await page.keyboard.press('Escape');

  // Concluir a conexa é independente por dia.
  await bag.locator('.child.rel input[type=checkbox]').check();
  await go(page, 'lista', '2026-12-03');
  assert.equal(await page.locator('.child.rel input[type=checkbox]').isChecked(), false);
}));

test('concluir tarefas e subtarefas, com progresso por período', withApp({}, async (page) => {
  await createTask(page, { title: 'Arrumar a cozinha', kind: 'recurring', scope: 'day', freq: 'daily', start: '2026-12-01', subtasks: ['Loiça', 'Bancadas'] });
  await createTask(page, { title: 'Mudar lençóis', kind: 'recurring', scope: 'week', start: '2026-12-01' });
  await go(page, 'lista');
  await page.locator('.listpage .segmented').getByRole('tab', { name: 'Dia' }).click();
  assert.equal(await page.locator('#progress-text').textContent(), '0/2');
  await page.getByLabel('Concluir: Arrumar a cozinha').check();
  await page.getByLabel('Concluir: Loiça').check();
  assert.equal(await page.locator('#progress-text').textContent(), '1/2');
  assert.equal(await page.locator('.row.done .row-title').textContent(), 'Arrumar a cozinha');
  assert.equal(await page.locator('.child.done').count(), 1);

  await go(page, 'lista', '2026-12-02');
  assert.equal(await page.getByLabel('Concluir: Arrumar a cozinha').isChecked(), false, 'cada dia tem o seu registo');
  await page.getByLabel('Concluir: Mudar lençóis').check();
  await go(page, 'lista', '2026-12-05');
  assert.equal(await page.getByLabel('Concluir: Mudar lençóis').isChecked(), true, 'a tarefa da semana fica concluída em toda a semana');
  await go(page, 'lista', '2026-12-08');
  assert.equal(await page.getByLabel('Concluir: Mudar lençóis').isChecked(), false);

  // No calendário as concluídas aparecem riscadas; a ficha permite anular.
  await go(page, 'semana');
  assert.equal(await page.locator('.allday-cell').nth(1).locator('.chip.done').count(), 1);
  assert.equal(await page.locator('.band .chip.done').count(), 1);
  await page.locator('.allday-cell').nth(1).locator('.chip').click();
  const box = sheet(page).locator('.occ-bar input[type=checkbox]');
  assert.equal(await box.isChecked(), true);
  assert.match(await sheet(page).locator('.occ-bar').textContent(), /Terça-feira, 1 de dezembro de 2026/);
  await box.uncheck();
  assert.equal(await sheet(page).locator('[data-sub] input:checked').count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.allday-cell').nth(1).locator('.chip.done').count(), 0);
  await page.reload();
  await page.waitForSelector('.band .chip.done');
}));

test('eliminar uma tarefa pede confirmação e remove as subtarefas', withApp({}, async (page) => {
  await createTask(page, { title: 'Temporária', kind: 'once', scope: 'day', date: TODAY, subtasks: ['Passo 1'] });
  await page.locator('.chip').first().click();
  await sheet(page).getByRole('button', { name: 'Eliminar' }).click();
  const confirm = page.locator('dialog.dialog-small');
  assert.match(await confirm.textContent(), /Eliminar «Temporária» e as suas 1 subtarefa\(s\)\?/);
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  assert.equal((await state(page)).tasks.length, 2);
  await sheet(page).getByRole('button', { name: 'Eliminar' }).click();
  await page.locator('dialog.dialog-small').getByRole('button', { name: 'Eliminar' }).click();
  await sheet(page).waitFor({ state: 'detached' });
  assert.equal((await state(page)).tasks.length, 0);
  assert.equal(await page.locator('.chip').count(), 0);
}));

test('lista de todas as tarefas e pesquisa', withApp({ templates: ['eletro', 'crianca'] }, async (page) => {
  await go(page, 'tarefas');
  assert.equal(await page.locator('.tgroup').count(), 3);
  assert.match(await page.locator('#tasks-count').textContent(), /^\d+ tarefa\(s\)$/);
  const coffee = page.locator('tr', { hasText: 'Correr um ciclo de descalcificação' });
  assert.match(await coffee.textContent(), /A cada 2 meses \(lista do mês\)/);
  assert.equal(await coffee.getAttribute('class'), 'sub');

  await page.locator('#search').fill('descalcif');
  await page.waitForFunction(() => /resultado/.test(document.querySelector('#tasks-count').textContent));
  const rows = await page.locator('.ttable tbody tr .t-title').allTextContents();
  assert.deepEqual(rows, ['Máquina de café', 'Correr um ciclo de descalcificação']);

  await page.locator('#search').fill('natação');
  await page.waitForFunction(() => document.querySelectorAll('.ttable tbody tr').length === 1);
  assert.equal(await page.locator('.ttable tbody tr .t-title').textContent(), 'Treino de natação');

  await page.locator('#search').fill('xyz não existe');
  await page.locator('.empty').waitFor();
  assert.match(await page.locator('.empty').textContent(), /Nenhuma tarefa encontrada/);

  // Pesquisar a partir do calendário leva à lista de tarefas.
  await page.locator('#search').fill('');
  await go(page, 'semana');
  await page.locator('#search').fill('frigor');
  await page.waitForFunction(() => document.querySelector('#main').dataset.view === 'tarefas');
  assert.equal(await page.locator('.ttable tbody tr .t-title').first().textContent(), 'Frigorífico');
}));

test('criar tarefa num preset específico a partir da lista', withApp({}, async (page) => {
  await page.evaluate(() => window.organizador.store.savePreset({ name: 'Férias' }));
  await go(page, 'tarefas');
  await page.locator('.tgroup', { hasText: 'Férias' }).getByRole('button', { name: 'Nova tarefa' }).click();
  assert.equal(await page.locator('dialog [name=presetId] option:checked').textContent(), 'Férias');
  await fillEditor(page, { title: 'Fazer as malas', kind: 'none' });
  assert.match(await page.locator('.tgroup', { hasText: 'Férias' }).textContent(), /Fazer as malas/);
}));
