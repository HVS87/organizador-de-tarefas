import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createTask, download, go, stop, taskByTitle, withApp } from './helpers.js';

after(stop);

const dlg = (page) => page.locator('dialog.dialog-print');
const paper = (page) => dlg(page).locator('.paper');
const pick = (page, name, value) => dlg(page).locator(`input[name=${name}][value=${value}]`).check();
const tick = (page, name, on) => dlg(page).locator(`input[name=${name}]`).setChecked(on);
const texts = (page, sel) => paper(page).locator(sel).allTextContents();

async function openPrint(page, view, date = '2026-12-01') {
  await go(page, view, date);
  await page.getByRole('button', { name: 'Imprimir' }).first().click();
  await paper(page).waitFor();
}

/** Page count and size (in points) of a PDF produced by the browser. */
function pdfInfo(buf) {
  const s = buf.toString('latin1');
  const box = s.match(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/);
  return {
    pages: (s.match(/\/Type\s*\/Page(?![s\w])/g) || []).length,
    width: box ? Math.round(Number(box[3])) : null,
    height: box ? Math.round(Number(box[4])) : null,
  };
}

test('folha da semana: calendário em A4 horizontal por omissão', withApp({ templates: ['crianca', 'limpeza'] }, async (page) => {
  await openPrint(page, 'semana');
  assert.equal(await paper(page).getAttribute('class'), 'paper landscape color grid-week');
  assert.equal(await paper(page).locator('.phead h1').textContent(), 'Semana 49 · 30 nov – 6 dez de 2026');
  assert.match(await paper(page).locator('.phead p').textContent(), /Semana da criança · Limpeza da casa/);
  assert.equal(await paper(page).locator('.pday').count(), 7);
  assert.deepEqual((await texts(page, '.pday h2')).map((t) => t.trim()), ['Segunda-feira 30 nov', 'Terça-feira 1 dez', 'Quarta-feira 2 dez', 'Quinta-feira 3 dez', 'Sexta-feira 4 dez', 'Sábado 5 dez', 'Domingo 6 dez']);

  // As rotinas diárias ficam numa tabela com uma caixa por dia.
  const routines = await texts(page, '.ptracker .pt-name');
  assert.ok(routines.some((r) => r.includes('Preparar e dar o jantar')));
  assert.ok(routines.some((r) => r.includes('Cozinha: limpeza diária')));
  assert.equal(await paper(page).locator('.ptracker tbody tr').first().locator('td:not(.pt-name)').count(), 7);
  const tuesday = await paper(page).locator('.pday').nth(1).textContent();
  assert.match(tuesday, /17:45\s*Treino de natação/);
  assert.doesNotMatch(tuesday, /Preparar e dar o jantar/);
  assert.match(tuesday, /Incluir o saco da natação/, 'as tarefas conexas são impressas');

  assert.ok((await texts(page, '.pextra h2')).includes('Durante a semana'));
  assert.ok((await texts(page, '.pextra h2')).includes('Tarefas do mês'));
  assert.ok((await texts(page, '.plegend span')).some((t) => t.includes('Escola')));

  const size = await paper(page).evaluate((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
  assert.ok(Math.abs(size.w / 96 * 25.4 - 297) < 1, 'largura de A4 horizontal');
  assert.match(await dlg(page).locator('.dialog-foot').textContent(), /A4 horizontal/);
}));

test('orientação vertical e horizontal', withApp({ templates: ['crianca'] }, async (page) => {
  await openPrint(page, 'semana');
  await pick(page, 'orientation', 'portrait');
  assert.equal(await paper(page).getAttribute('data-orientation'), 'portrait');
  const w = await paper(page).evaluate((el) => el.offsetWidth);
  assert.ok(Math.abs(w / 96 * 25.4 - 210) < 1, 'largura de A4 vertical');
  const cols = await paper(page).locator('.pweek').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  assert.equal(cols, 4, 'na vertical os dias distribuem-se por 4 colunas');
  assert.match(await dlg(page).locator('.dialog-foot').textContent(), /A4 vertical/);
  await pick(page, 'orientation', 'landscape');
  assert.equal(await paper(page).locator('.pweek').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length), 7);

  // A pré-visualização cabe sempre na área disponível.
  const fits = await dlg(page).evaluate((el) => {
    const wrap = el.querySelector('#print-preview');
    return wrap.scrollWidth <= wrap.clientWidth + 1;
  });
  assert.ok(fits);
}));

test('impressora a cores ou a preto e branco', withApp({ templates: ['crianca'] }, async (page) => {
  await openPrint(page, 'dia');
  const style = (sel, prop) => paper(page).locator(sel).first().evaluate((el, p) => getComputedStyle(el)[p], prop);
  assert.equal(await paper(page).getAttribute('data-color'), 'color');
  assert.equal(await style('.pi .psym', 'display'), 'none');
  assert.notEqual(await style('.pi', 'borderLeftWidth'), '0px');
  assert.notEqual(await style('.pi', 'backgroundColor'), 'rgba(0, 0, 0, 0)');
  assert.notEqual(await style('.plegend .pswatch', 'display'), 'none');
  assert.match(await dlg(page).textContent(), /distinguidas por cores/);

  await pick(page, 'color', 'bw');
  assert.equal(await paper(page).getAttribute('data-color'), 'bw');
  assert.notEqual(await style('.pi .psym', 'display'), 'none');
  assert.equal(await style('.pi', 'borderLeftWidth'), '0px');
  assert.equal(await style('.pi', 'backgroundColor'), 'rgba(0, 0, 0, 0)');
  assert.equal(await style('.plegend .pswatch', 'display'), 'none');
  assert.match(await dlg(page).textContent(), /distinguidas por símbolos/);
  // Cada categoria tem o seu símbolo na legenda e nas tarefas.
  const legend = await texts(page, '.plegend span');
  assert.ok(legend.includes('■Escola') && legend.includes('●Refeições') && legend.includes('▲Atividades'));
  const swim = paper(page).locator('.pi', { hasText: /17:45s*Treino de natação/ });
  assert.equal(await swim.locator('.psym').textContent(), '▲');
}));

test('folha do dia: checklist com secções, subtarefas e opções', withApp({ templates: ['crianca', 'limpeza'] }, async (page) => {
  await openPrint(page, 'dia');
  assert.equal(await paper(page).getAttribute('class'), 'paper portrait color list-day');
  assert.equal(await paper(page).locator('.phead h1').textContent(), 'Terça-feira, 1 de dezembro de 2026');
  assert.deepEqual(await texts(page, '.psec h2'), ['Com hora marcada', 'Ao longo do dia', 'Tarefas da semana', 'Tarefas do mês']);
  const bag = paper(page).locator('.pi', { hasText: 'Preparar a mochila da escola' });
  assert.equal(await bag.locator('.ptime').textContent(), '07:55');
  assert.equal(await bag.locator('.pk').count(), 7, '6 subtarefas e 1 tarefa conexa');
  assert.equal(await bag.locator('.pl .pbox').count(), 1);
  assert.equal(await paper(page).locator('.pmat').count(), 0);

  await tick(page, 'materials', true);
  assert.match(await paper(page).locator('.pi', { hasText: /17:45s*Treino de natação/ }).locator('.pmat').textContent(), /Fato de banho, Touca/);
  await tick(page, 'subs', false);
  assert.equal(await paper(page).locator('.pk').count(), 0);
  await tick(page, 'wider', false);
  assert.deepEqual(await texts(page, '.psec h2'), ['Com hora marcada', 'Ao longo do dia']);
  await tick(page, 'legend', false);
  assert.equal(await paper(page).locator('.plegend').count(), 0);
  await tick(page, 'notes', true);
  assert.equal(await paper(page).locator('.pnotes .pline').count(), 4);

  // Mudar a data na caixa de impressão.
  await dlg(page).locator('input[name=date]').fill('2026-12-06');
  await dlg(page).locator('input[name=date]').dispatchEvent('change');
  assert.equal(await paper(page).locator('.phead h1').textContent(), 'Domingo, 6 de dezembro de 2026');
  assert.equal(await paper(page).locator('.pi', { hasText: 'Levar à escola' }).count(), 0);
}));

test('folha do mês: calendário, rotinas e tarefas semanais', withApp({ templates: ['limpeza'] }, async (page) => {
  await openPrint(page, 'mes');
  assert.equal(await paper(page).getAttribute('class'), 'paper landscape color grid-month');
  assert.equal(await paper(page).locator('.phead h1').textContent(), 'Dezembro de 2026');
  assert.equal(await paper(page).locator('.pmonth td:not(.other)').count(), 31);
  assert.equal(await paper(page).locator('.pmonth td.other').count(), 4);
  assert.deepEqual(await texts(page, '.pmonth tbody .pwk'), ['S49', 'S50', 'S51', 'S52', 'S53']);
  const sat5 = paper(page).locator('.pmonth td:not(.other)').nth(4);
  assert.equal(await sat5.locator('.pnum').textContent(), '5');
  assert.match(await sat5.textContent(), /Limpar vidros e janelas/, '1.º sábado do mês');
  assert.doesNotMatch(await paper(page).locator('.pmonth td:not(.other)').nth(11).textContent(), /Limpar vidros e janelas/);
  assert.doesNotMatch(await sat5.textContent(), /Cozinha: limpeza diária/, 'as rotinas diárias ficam fora das células');

  const daily = paper(page).locator('.ptracker.many');
  assert.equal(await daily.locator('thead th').count(), 32);
  assert.ok((await daily.locator('.pt-name').allTextContents()).some((n) => n.includes('Cozinha: limpeza diária')));
  const weekly = paper(page).locator('.pextra .ptracker');
  assert.deepEqual(await weekly.locator('thead th').allTextContents(), ['', 'S49', 'S50', 'S51', 'S52', 'S53']);
  const rugs = weekly.locator('tr', { hasText: 'Lavar os tapetes das casas de banho' });
  assert.deepEqual(await rugs.locator('td:not(.pt-name)').evaluateAll((els) => els.map((e) => e.className)), ['na', '', 'na', '', 'na'], 'de duas em duas semanas');
  assert.ok((await texts(page, '.pextra .psec .ptitle')).includes('Limpar rodapés, portas e interruptores'));

  await tick(page, 'routines', false);
  assert.equal(await paper(page).locator('.ptracker.many').count(), 0);
  assert.match(await sat5.textContent(), /Cozinha: limpeza diária/);
  await tick(page, 'wider', false);
  assert.equal(await paper(page).locator('.pextra .ptracker').count(), 0);

  // Em checklist, o mês lista todos os dias.
  await pick(page, 'layout', 'list');
  assert.equal(await paper(page).getAttribute('class'), 'paper portrait color list-month');
  assert.equal((await texts(page, '.psec h2')).filter((t) => /-feira|Sábado|Domingo/.test(t)).length, 31);
}));

test('trocar de período e de formato na caixa de impressão', withApp({ templates: ['crianca'] }, async (page) => {
  await openPrint(page, 'dia');
  await pick(page, 'scope', 'week');
  assert.equal(await paper(page).getAttribute('class'), 'paper portrait color list-week');
  assert.equal((await texts(page, '.psec h2'))[1], 'Segunda-feira, 30 nov');
  await pick(page, 'layout', 'grid');
  assert.equal(await paper(page).getAttribute('class'), 'paper landscape color grid-week');
  await pick(page, 'scope', 'month');
  assert.equal(await paper(page).getAttribute('class'), 'paper landscape color grid-month');
  await pick(page, 'scope', 'day');
  assert.equal(await paper(page).getAttribute('class'), 'paper portrait color list-day', 'o dia é sempre checklist');
  assert.match(await dlg(page).textContent(), /O dia é sempre impresso em checklist/);
}));

test('escolher os presets a incluir na impressão', withApp({ templates: ['crianca', 'limpeza'] }, async (page) => {
  await page.getByLabel('Limpeza da casa').uncheck(); // desativado no calendário
  await openPrint(page, 'dia');
  const boxes = dlg(page).locator('input[name=preset]');
  assert.deepEqual(await boxes.evaluateAll((els) => els.map((e) => e.checked)), [true, true, false]);
  assert.match(await dlg(page).textContent(), /Limpeza da casa \(desativado\)/);
  const has = async (title) => (await paper(page).locator('.pi', { hasText: title }).count()) > 0;
  assert.equal(await has('Levar à escola'), true);
  assert.equal(await has('Cozinha: limpeza diária'), false);

  await boxes.nth(2).check(); // incluir um preset desativado só para imprimir
  assert.equal(await has('Cozinha: limpeza diária'), true);
  assert.match(await paper(page).locator('.phead p').textContent(), /Semana da criança · Limpeza da casa/);
  await boxes.nth(1).uncheck();
  assert.equal(await has('Levar à escola'), false);
  assert.equal(await has('Cozinha: limpeza diária'), true);
  await boxes.nth(2).uncheck();
  assert.match(await paper(page).textContent(), /Sem tarefas neste período/);

  // A seleção para impressão não altera os presets ativos.
  await page.keyboard.press('Escape');
  assert.equal(await page.getByLabel('Limpeza da casa').isChecked(), false);
  assert.equal(await page.getByLabel('Semana da criança').isChecked(), true);
}));

test('tarefas desativadas não são impressas', withApp({}, async (page) => {
  await createTask(page, { title: 'Aspirar', kind: 'recurring', scope: 'day', freq: 'daily', start: '2026-11-01' });
  await createTask(page, { title: 'Loiça', kind: 'recurring', scope: 'day', freq: 'daily', start: '2026-11-01' });
  const t = await taskByTitle(page, 'Aspirar');
  await page.evaluate((id) => window.organizador.store.setSkip(id, '2026-12-01', true), t.id);
  await page.locator('#show-off').check();
  await openPrint(page, 'dia');
  assert.deepEqual((await texts(page, '.pi .ptitle')).map((s) => s.trim()), ['Loiça']);
}));

test('imprimir envia a folha certa para a impressora', withApp({ templates: ['crianca'] }, async (page) => {
  await openPrint(page, 'semana');
  await dlg(page).getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await page.evaluate(() => window.__printed), 1);
  assert.equal(await page.locator('#print-root .paper').getAttribute('class'), 'paper landscape color grid-week');
  assert.equal(await page.locator('#page-style').textContent(), '@page { size: A4 landscape; margin: 10mm; }');
  assert.equal(await page.evaluate(() => document.body.classList.contains('printing')), true);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.evaluate(() => document.body.classList.contains('printing')), false);

  await pick(page, 'orientation', 'portrait');
  await pick(page, 'color', 'bw');
  await dlg(page).getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await page.evaluate(() => window.__printed), 2);
  assert.equal(await page.locator('#print-root .paper').getAttribute('class'), 'paper portrait bw grid-week');
  assert.equal(await page.locator('#page-style').textContent(), '@page { size: A4 portrait; margin: 10mm; }');
}));

test('PDF real: só a folha é impressa, em A4 na orientação escolhida', withApp({ templates: ['crianca', 'limpeza', 'eletro'] }, async (page) => {
  await openPrint(page, 'semana');
  await dlg(page).getByRole('button', { name: 'Imprimir' }).click();
  await page.emulateMedia({ media: 'print' });
  const shown = await page.evaluate(() => ({
    root: getComputedStyle(document.querySelector('#print-root')).display,
    topbar: getComputedStyle(document.querySelector('.topbar')).display,
    layout: getComputedStyle(document.querySelector('.layout')).display,
    dialog: getComputedStyle(document.querySelector('dialog.dialog-print')).display,
    bg: getComputedStyle(document.querySelector('#print-root .ptracker td.pt-name')).borderLeftColor,
  }));
  assert.deepEqual([shown.root, shown.topbar, shown.layout, shown.dialog], ['block', 'none', 'none', 'none']);
  assert.notEqual(shown.bg, 'rgb(0, 0, 0)', 'as cores das categorias mantêm-se na impressão');
  const landscape = pdfInfo(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  assert.deepEqual([landscape.width, landscape.height], [842, 595]);
  assert.ok(landscape.pages >= 1 && landscape.pages <= 3, `semana em ${landscape.pages} página(s)`);

  await page.emulateMedia({ media: 'screen' });
  await pick(page, 'scope', 'day');
  await dlg(page).getByRole('button', { name: 'Imprimir' }).click();
  await page.emulateMedia({ media: 'print' });
  const portrait = pdfInfo(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  assert.deepEqual([portrait.width, portrait.height], [595, 842]);
  assert.ok(portrait.pages <= 2, `dia com três presets em ${portrait.pages} página(s)`);
}));

test('imprimir pelo menu do navegador usa a vista atual', withApp({ templates: ['crianca'] }, async (page) => {
  await go(page, 'mes', '2026-12-01');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('#print-root .paper').getAttribute('class'), 'paper landscape color grid-month');
  await go(page, 'dia', '2026-12-03');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('#print-root .phead h1').textContent(), 'Quinta-feira, 3 de dezembro de 2026');
  assert.equal(await page.locator('#page-style').textContent(), '@page { size: A4 portrait; margin: 10mm; }');
}));

test('imprimir a ficha de uma tarefa, com subtarefas, instruções e registo', withApp({ templates: ['eletro'] }, async (page) => {
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Máquina de café', exact: true }).click();
  await page.locator('dialog.dialog-sheet').getByRole('button', { name: 'Imprimir ficha' }).click();
  await paper(page).waitFor();
  assert.equal(await paper(page).getAttribute('class'), 'paper portrait color task');
  assert.equal(await dlg(page).locator('input[name=scope]').count(), 0, 'sem opções de período');
  assert.match(await paper(page).locator('.phead h1').textContent(), /Máquina de café/);
  assert.match(await paper(page).locator('.phead p').textContent(), /Manutenção de eletrodomésticos/);
  assert.match(await paper(page).locator('.pmeta').textContent(), /Eletrodomésticos de cozinha.*Sem agendamento/);
  assert.deepEqual(await texts(page, '.ptask section h2'), ['Descrição e instruções', 'Materiais necessários', 'Subtarefas', 'Notas', 'Registo de execução']);
  assert.equal(await paper(page).locator('.pstep').count(), 6);
  const step = paper(page).locator('.pstep', { hasText: 'Correr um ciclo de descalcificação' });
  assert.match(await step.textContent(), /A cada 2 meses \(lista do mês\)/);
  assert.match(await step.textContent(), /Encher o depósito com água e descalcificante/);
  assert.equal(await step.locator('.pbox').count(), 1);
  assert.equal(await paper(page).locator('.plog tbody tr').count(), 6);
  await tick(page, 'log', false);
  assert.equal(await paper(page).locator('.plog').count(), 0);

  await pick(page, 'color', 'bw');
  await dlg(page).getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await page.locator('#print-root .paper').getAttribute('class'), 'paper portrait bw task');
  assert.equal(await page.locator('#print-root .ptask').count(), 1);
}));

test('ficha impressa inclui tarefas conexas, links, vídeos e anexos', withApp({}, async (page) => {
  await createTask(page, { title: 'Preparar a mochila', kind: 'recurring', scope: 'day', freq: 'daily', start: '2026-11-01' });
  await createTask(page, {
    title: 'Treino', kind: 'recurring', scope: 'day', freq: 'weekly', weekdays: [2], start: '2026-11-01', save: false,
    related: [{ text: 'Levar o equipamento', target: 'Preparar a mochila' }],
    links: [{ label: 'Clube', url: 'exemplo.pt/clube' }],
    videos: [{ label: 'Aquecimento', url: 'https://exemplo.pt/v/1' }],
  });
  await page.locator('#attachment-input').setInputFiles({ name: 'regulamento.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await page.locator('#attachment-list li').waitFor();
  await page.locator('dialog.dialog-editor').getByRole('button', { name: 'Guardar' }).click();
  await go(page, 'tarefas');
  await page.getByRole('button', { name: 'Treino', exact: true }).click();
  await page.locator('dialog.dialog-sheet').getByRole('button', { name: 'Imprimir ficha' }).click();
  const text = await paper(page).textContent();
  assert.match(text, /Tarefas conexas.*Levar o equipamento.*junto com «Preparar a mochila»/s);
  assert.match(text, /Vídeos instrucionais.*Aquecimento.*https:\/\/exemplo\.pt\/v\/1/s);
  assert.match(text, /Links.*Clube.*https:\/\/exemplo\.pt\/clube/s);
  assert.match(text, /Documentos anexos.*regulamento\.pdf/s);
}));

test('dossier do preset: capa com índice e uma ficha por tarefa', withApp({ templates: ['eletro'] }, async (page) => {
  await go(page, 'presets');
  await page.locator('[data-preset-card]', { hasText: 'Manutenção de eletrodomésticos' }).getByRole('button', { name: 'Dossier' }).click();
  await paper(page).waitFor();
  assert.equal(await paper(page).getAttribute('class'), 'paper portrait color dossier');
  assert.match(await paper(page).locator('.pcover').textContent(), /Dossier de tarefas.*Manutenção de eletrodomésticos.*Índice/s);
  assert.equal(await paper(page).locator('.pcover ol li').count(), 12);
  assert.equal(await paper(page).locator('.ptask').count(), 12);
  assert.match(await paper(page).locator('.pcover .pfoot').textContent(), /Emitido em 01\/12\/2026/);

  await dlg(page).getByRole('button', { name: 'Imprimir' }).click();
  await page.emulateMedia({ media: 'print' });
  const info = pdfInfo(await page.pdf({ preferCSSPageSize: true }));
  assert.deepEqual([info.width, info.height], [595, 842]);
  assert.ok(info.pages >= 13, `capa e 12 fichas em páginas separadas (${info.pages})`);
}));

test('exportar a checklist do dia, da semana e do mês', withApp({ templates: ['crianca'] }, async (page) => {
  const setScope = (name) => page.locator('.listpage .segmented').getByRole('tab', { name }).click();
  await go(page, 'lista', '2026-12-01');
  await setScope('Dia');
  await page.getByLabel('Concluir: Levar à escola').check();

  const md = await download(page, () => page.getByRole('button', { name: 'Markdown' }).click());
  assert.equal(md.name, 'tarefas-dia-2026-12-01.md');
  assert.match(md.text, /^# Terça-feira, 1 de dezembro de 2026\n/);
  assert.match(md.text, /- \[x\] 08:30 Levar à escola/);
  assert.match(md.text, /- \[ \] 07:55 Preparar a mochila da escola\n {2}- \[ \] Cadernos e manuais do dia/);
  assert.match(md.text, / {2}- \[ \] Incluir o saco da natação .* \(Treino de natação\)/);
  assert.match(md.text, /## Tarefas da semana/);

  const txt = await download(page, () => page.getByRole('button', { name: 'Texto' }).click());
  assert.equal(txt.name, 'tarefas-dia-2026-12-01.txt');
  assert.match(txt.text, /^TERÇA-FEIRA, 1 DE DEZEMBRO DE 2026\n=+/);
  assert.match(txt.text, /\[x\] 08:30 Levar à escola/);

  await setScope('Semana');
  const csv = await download(page, () => page.getByRole('button', { name: 'CSV' }).click());
  assert.equal(csv.name, 'tarefas-semana-2026-11-30.csv');
  const lines = csv.text.replace(/^﻿/, '').trim().split('\r\n');
  assert.equal(lines[0], 'Secção;Data;Hora;Tarefa;Subtarefa;Categoria;Preset;Concluída');
  assert.ok(lines.includes('Terça-feira, 1 dez;01/12/2026;08:30;Levar à escola;;Escola;Semana da criança;Sim'));
  assert.ok(lines.includes('Quarta-feira, 2 dez;02/12/2026;08:30;Levar à escola;;Escola;Semana da criança;Não'));
  assert.ok(lines.every((l) => l.split(';').length >= 8));

  await setScope('Mês');
  const month = await download(page, () => page.getByRole('button', { name: 'Markdown' }).click());
  assert.equal(month.name, 'tarefas-mes-2026-12-01.md');
  assert.match(month.text, /^# Dezembro de 2026/);
  assert.match(month.text, /## Quinta-feira, 31 dez/);
  assert.match(month.text, /## Semana 53 \(28 dez – 3 jan\)/);

  await setScope('Dia');
  await page.getByRole('button', { name: 'Copiar' }).click();
  await page.waitForFunction(() => document.querySelector('#toast').textContent === 'Lista copiada.');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(clip, /\[x\] 08:30 Levar à escola/);
}));
