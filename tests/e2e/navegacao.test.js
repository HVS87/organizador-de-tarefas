import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { chipTitles, createTask, go, rowTitles, stop, TODAY, withApp } from './helpers.js';

after(stop);

const title = (page) => page.locator('#period-title').textContent();

test('abre na vista de semana, sem erros e com o dia de hoje destacado', withApp({}, async (page) => {
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'semana');
  assert.equal(await title(page), '30 nov – 6 dez de 2026');
  assert.equal(await page.locator('.col-head.today .num').textContent(), '1');
  assert.equal(await page.locator('.cal-head .col-head').count(), 7);
  assert.match(await page.title(), /Organizador de Tarefas/);
  assert.match(page.url(), /#\/semana\/2026-12-01$/);
  assert.equal(await page.locator('html').getAttribute('lang'), 'pt-PT');
}));

test('alternar entre dia, semana, mês e lista', withApp({}, async (page) => {
  await page.getByRole('tab', { name: 'Dia', exact: true }).click();
  assert.equal(await title(page), 'Terça-feira, 1 de dezembro de 2026');
  assert.equal(await page.locator('.cal-head .col-head').count(), 1);
  await page.getByRole('tab', { name: 'Mês', exact: true }).click();
  assert.equal(await title(page), 'Dezembro de 2026');
  assert.equal(await page.locator('.mcell').count(), 35);
  assert.equal(await page.locator('.mcell.today .mnum').textContent(), '1 dez');
  await page.getByRole('tab', { name: 'Lista', exact: true }).click();
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'lista');
  await page.getByRole('tab', { name: 'Semana', exact: true }).first().click();
  assert.equal(await page.locator('#view-switch [aria-selected=true]').textContent(), 'Semana');
}));

test('anterior, seguinte e hoje em cada vista', withApp({}, async (page) => {
  const next = page.getByRole('button', { name: 'Período seguinte' });
  const prev = page.getByRole('button', { name: 'Período anterior' });
  await next.click();
  assert.equal(await title(page), '7 – 13 de dezembro de 2026');
  await prev.click();
  await prev.click();
  assert.equal(await title(page), '23 – 29 de novembro de 2026');
  await page.getByRole('button', { name: 'Hoje' }).click();
  assert.equal(await title(page), '30 nov – 6 dez de 2026');

  await go(page, 'dia', '2026-12-31');
  await next.click();
  assert.equal(await title(page), 'Sexta-feira, 1 de janeiro de 2027');

  await go(page, 'mes', '2027-01-31');
  await next.click();
  assert.equal(await title(page), 'Fevereiro de 2027');
  assert.equal(await page.locator('.mcell:not(.other)').count(), 28);
  await prev.click();
  await prev.click();
  assert.equal(await title(page), 'Dezembro de 2026');
}));

test('o retrocesso do navegador volta à vista anterior', withApp({}, async (page) => {
  await page.getByRole('tab', { name: 'Mês', exact: true }).click();
  await page.getByRole('tab', { name: 'Dia', exact: true }).click();
  await page.goBack();
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'mes');
}));

test('abrir diretamente um endereço com vista e data', withApp({ hash: '#/mes/2027-03-15' }, async (page) => {
  assert.equal(await title(page), 'Março de 2027');
}));

test('mini calendário: escolher um dia e mudar de mês', withApp({}, async (page) => {
  assert.match(await page.locator('.mini-head span').textContent(), /Dezembro de 2026/);
  assert.equal(await page.locator('.mini-grid button.today').textContent(), '1');
  await page.getByRole('button', { name: 'quinta-feira, 10 de dezembro de 2026' }).click();
  assert.equal(await title(page), '7 – 13 de dezembro de 2026');
  assert.equal(await page.locator('.mini-grid button.sel').textContent(), '10');
  await page.getByRole('button', { name: 'Mês seguinte' }).click();
  assert.match(await page.locator('.mini-head span').textContent(), /Janeiro de 2027/);
  assert.equal(await title(page), '7 – 13 de dezembro de 2026', 'navegar no mini calendário não muda a vista');
  await page.getByRole('button', { name: 'sexta-feira, 15 de janeiro de 2027' }).click();
  assert.equal(await title(page), '11 – 17 de janeiro de 2027');
}));

test('clicar no cabeçalho de um dia abre a vista desse dia', withApp({}, async (page) => {
  await page.locator('.col-head').nth(3).click();
  assert.equal(await title(page), 'Quinta-feira, 3 de dezembro de 2026');
  await go(page, 'mes');
  await page.getByRole('button', { name: 'sábado, 12 de dezembro de 2026' }).last().click();
  assert.equal(await title(page), 'Sábado, 12 de dezembro de 2026');
}));

test('menu lateral: navegação e recolher', withApp({}, async (page) => {
  await page.getByRole('button', { name: 'Presets e templates' }).click();
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'presets');
  assert.equal((await page.locator('#side-nav [aria-current=page]').textContent()).trim(), 'Presets e templates');
  assert.equal(await page.locator('#view-switch').isVisible(), false, 'controlos de calendário escondidos fora do calendário');
  await page.getByRole('button', { name: 'Todas as tarefas' }).click();
  assert.equal(await title(page), 'Tarefas');
  await page.getByRole('button', { name: 'Definições' }).click();
  assert.equal(await title(page), 'Definições');
  await page.getByRole('button', { name: 'Calendário' }).click();
  assert.equal(await page.locator('#view-switch').isVisible(), true);

  await page.getByRole('button', { name: 'Menu principal' }).click();
  assert.ok(await page.evaluate(() => document.body.classList.contains('sidebar-closed')));
  await page.reload();
  await page.waitForSelector('#main[data-view]');
  assert.ok(await page.evaluate(() => document.body.classList.contains('sidebar-closed')), 'a preferência é lembrada');
}));

test('atalhos de teclado', withApp({}, async (page) => {
  await page.locator('#main').focus();
  await page.keyboard.press('m');
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'mes');
  await page.keyboard.press('d');
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'dia');
  await page.keyboard.press('l');
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'lista');
  await page.keyboard.press('s');
  await go(page, 'semana', '2027-05-05');
  await page.keyboard.press('t');
  assert.match(page.url(), new RegExp(`${TODAY}$`));
  await page.keyboard.press('c');
  await page.locator('dialog.dialog-editor').waitFor();
  await page.keyboard.type('m'); // escrever num campo não muda de vista
  assert.equal(await page.locator('dialog [name=title]').inputValue(), 'm');
  await page.keyboard.press('Escape');
  await page.locator('dialog.dialog-editor').waitFor({ state: 'detached' });
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
}));

test('vistas vazias orientam o utilizador', withApp({}, async (page) => {
  await go(page, 'lista');
  assert.match(await page.locator('.empty').textContent(), /Sem tarefas neste período/);
  await page.locator('.empty').getByRole('button', { name: 'Ver presets e templates' }).click();
  assert.equal(await page.locator('#main').getAttribute('data-view'), 'presets');
  assert.equal(await page.locator('[data-template-card]').count(), 3);
}));

test('as três integrações aparecem no sítio certo em cada vista', withApp({}, async (page) => {
  await createTask(page, { title: 'Dentista', kind: 'once', scope: 'day', date: '2026-12-03', time: '15:30', duration: 45 });
  await createTask(page, { title: 'Comprar prenda', kind: 'once', scope: 'day', date: '2026-12-03' });
  await createTask(page, { title: 'Mudar lençóis', kind: 'recurring', scope: 'week', start: '2026-12-01' });
  await createTask(page, { title: 'Limpar vidros', kind: 'recurring', scope: 'month', start: '2026-12-01' });

  // Semana
  assert.deepEqual(await page.locator('.band').nth(0).locator('.chip-title').allTextContents(), ['Mudar lençóis']);
  assert.deepEqual(await page.locator('.band').nth(1).locator('.chip-title').allTextContents(), ['Limpar vidros']);
  assert.deepEqual(await page.locator('.allday-cell').nth(3).locator('.chip-title').allTextContents(), ['Comprar prenda']);
  const ev = page.locator('.daycol').nth(3).locator('.event');
  assert.equal(await ev.count(), 1);
  assert.equal(await ev.locator('.event-time').textContent(), '15:30');
  const box = await ev.evaluate((el) => ({ top: el.style.top, height: el.style.height }));
  assert.equal(box.top, `${15.5 * 48}px`);
  assert.equal(box.height, `${(45 / 60) * 48 - 2}px`);

  // Dia
  await go(page, 'dia', '2026-12-03');
  assert.deepEqual(await chipTitles(page, '.cal'), ['Comprar prenda', 'Dentista']);
  assert.deepEqual(await rowTitles(page, '.sidepanel .panel:nth-child(1)'), ['Mudar lençóis']);
  assert.deepEqual(await rowTitles(page, '.sidepanel .panel:nth-child(2)'), ['Limpar vidros']);
  await go(page, 'dia', '2026-12-04');
  assert.deepEqual(await chipTitles(page, '.cal'), []);

  // Mês
  await go(page, 'mes');
  assert.deepEqual(await page.locator('.month > .band .chip-title').allTextContents(), ['Limpar vidros']);
  const cell = page.locator('.mcell[data-date="2026-12-03"]');
  assert.deepEqual(await cell.locator('.chip-title').allTextContents(), ['Dentista', 'Comprar prenda']);
  assert.equal(await cell.locator('.chip-time').textContent(), '15:30');
  assert.equal(await page.locator('.mrow').first().locator('.wk small').textContent(), '0/1');

  // Lista do dia
  await go(page, 'lista', '2026-12-03');
  await page.locator('.listpage .segmented').getByRole('tab', { name: 'Dia' }).click();
  assert.deepEqual(await page.locator('.lsec h3').evaluateAll((els) => els.map((e) => e.firstChild.textContent)), ['Com hora marcada', 'Ao longo do dia', 'Tarefas da semana', 'Tarefas do mês']);
}));

test('tarefas sobrepostas ficam lado a lado na grelha horária', withApp({}, async (page) => {
  await createTask(page, { title: 'A', kind: 'once', scope: 'day', date: TODAY, time: '09:00', duration: 60 });
  await createTask(page, { title: 'B', kind: 'once', scope: 'day', date: TODAY, time: '09:30', duration: 60 });
  await createTask(page, { title: 'C', kind: 'once', scope: 'day', date: TODAY, time: '11:00', duration: 30 });
  await go(page, 'dia');
  const boxes = await page.locator('.daycol .event').evaluateAll((els) => els.map((e) => ({ t: e.querySelector('.event-title').textContent, left: e.style.left, width: e.style.width })));
  assert.deepEqual(boxes.map((b) => [b.t, b.left]), [['A', '0%'], ['B', '50%'], ['C', '0%']]);
  assert.match(boxes[0].width, /50%/);
  assert.match(boxes[2].width, /100%/);
}));

test('no mês, os dias com muitas tarefas mostram «+N mais»', withApp({ templates: ['crianca'] }, async (page) => {
  await go(page, 'mes');
  const cell = page.locator('.mcell[data-date="2026-12-02"]');
  assert.equal(await cell.locator('.chip').count(), 4);
  const more = cell.locator('.more');
  assert.match(await more.textContent(), /^\+\d+ mais$/);
  await more.click();
  assert.equal(await title(page), 'Quarta-feira, 2 de dezembro de 2026');
}));

test('ecrã de telemóvel: sem deslocamento horizontal e menu sobreposto', withApp({ viewport: { width: 390, height: 780 }, templates: ['crianca'] }, async (page) => {
  for (const view of ['dia', 'semana', 'mes', 'lista', 'tarefas', 'presets', 'definicoes']) {
    await go(page, view);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const wide = overflow > 0 ? await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.sidebar')).slice(0, 4).map((e) => e.tagName + '.' + e.className)) : [];
    assert.ok(overflow <= 0, `a vista ${view} não transborda (${overflow}px: ${wide.join(', ')})`);
  }
  assert.ok(await page.evaluate(() => document.body.classList.contains('sidebar-closed')));
  await page.getByRole('button', { name: 'Menu principal' }).click();
  await page.getByRole('button', { name: 'Todas as tarefas' }).click();
  assert.ok(await page.evaluate(() => document.body.classList.contains('sidebar-closed')), 'o menu fecha depois de navegar');
  await page.getByRole('button', { name: 'Nova tarefa' }).first().click();
  const w = await page.locator('dialog.dialog-editor').evaluate((el) => el.getBoundingClientRect().width);
  assert.ok(w <= 390);
}));
