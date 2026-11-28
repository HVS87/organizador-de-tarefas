import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY, validatePreset } from '../../js/store.js';
import { getOccurrences } from '../../js/engine.js';
import { buildChecklist, countItems, toCSV, toMarkdown, toText } from '../../js/checklist.js';
import { TEMPLATES } from '../../js/templates.js';
import { daily, monthList, newStore, weekList, weekly } from './helpers.js';

test('estado inicial tem um preset ativo e uma categoria', () => {
  const { store } = newStore();
  assert.equal(store.state.presets.length, 1);
  assert.equal(store.state.presets[0].active, true);
  assert.equal(store.state.categories.length, 1);
  assert.equal(store.state.tasks.length, 0);
});

test('guardar persiste e recarregar repõe o estado', () => {
  const { store, storage, add } = newStore();
  const t = add('Regar plantas', weekly([6]), { materials: ['Regador', '  ', 'Adubo'], notes: 'Pouca água no inverno' });
  store.toggleDone(`${t.id}|2026-12-05`);
  const again = createStore(storage, null);
  const loaded = again.task(t.id);
  assert.equal(loaded.title, 'Regar plantas');
  assert.deepEqual(loaded.materials, ['Regador', 'Adubo']);
  assert.equal(again.state.done[`${t.id}|2026-12-05`], true);
  assert.ok(storage.getItem(STORAGE_KEY).includes('Regar plantas'));
});

test('dados guardados corrompidos não impedem o arranque', () => {
  const { storage } = newStore();
  storage.setItem(STORAGE_KEY, '{isto não é json');
  const store = createStore(storage, null);
  assert.equal(store.state.presets.length, 1);
});

test('ficha da tarefa guarda todos os campos', () => {
  const { store, add } = newStore();
  const cat = store.saveCategory({ name: 'Cozinha', color: '#f6bf26', shape: '■' });
  const t = add('Máquina do café', { kind: 'none' }, {
    categoryId: cat.id,
    description: 'Manutenção geral',
    materials: ['Descalcificante'],
    links: [{ label: 'Manual', url: 'https://exemplo.pt/manual' }, { label: 'vazio', url: '' }],
    videos: [{ label: 'Descalcificar', url: 'https://exemplo.pt/video' }],
    notes: 'Comprar pastilhas',
  });
  assert.equal(t.categoryId, cat.id);
  assert.equal(t.links.length, 1);
  assert.equal(t.videos[0].label, 'Descalcificar');
  assert.equal(t.description, 'Manutenção geral');
  const edited = store.saveTask({ id: t.id, title: 'Máquina de café' });
  assert.equal(edited.title, 'Máquina de café');
  assert.equal(edited.notes, 'Comprar pastilhas', 'editar um campo não apaga os restantes');
});

test('validações ao guardar', () => {
  const { store, add, presetId } = newStore();
  assert.throws(() => store.saveTask({ presetId: 'nao-existe', title: 'x', schedule: { kind: 'none' } }), /preset/);
  assert.throws(() => add('Sem data', { kind: 'once', scope: 'day' }), /data/);
  assert.throws(() => add('Sem início', { kind: 'recurring', scope: 'day', freq: 'daily' }), /início/);
  assert.throws(() => add('Fim antes', daily({ start: '2026-12-10', end: '2026-12-01' })), /fim/);
  assert.equal(add('  ', { kind: 'none' }).title, 'Sem título');
  const p = add('Principal', daily());
  const s = add('Sub', { kind: 'inherit' }, { parentId: p.id });
  assert.throws(() => store.saveTask({ presetId, parentId: s.id, title: 'Neta', schedule: { kind: 'inherit' } }), /subtarefa/i);
  assert.equal(add('Órfã', { kind: 'inherit' }).schedule.kind, 'none', 'herdar só faz sentido numa subtarefa');
});

test('subtarefas seguem o preset da principal e a ordem de criação', () => {
  const { store, add } = newStore();
  const other = store.savePreset({ name: 'Outro' });
  const p = add('Principal', daily());
  add('Um', { kind: 'inherit' }, { parentId: p.id });
  add('Dois', { kind: 'inherit' }, { parentId: p.id });
  store.saveTask({ id: p.id, presetId: other.id });
  assert.deepEqual(store.childrenOf(p.id).map((c) => [c.title, c.presetId === other.id]), [['Um', true], ['Dois', true]]);
});

test('eliminar remove subtarefas, referências e registos', async () => {
  const { store, add, files } = newStore();
  await files.put({ id: 'f1', name: 'manual.pdf', type: 'application/pdf', size: 3, dataUrl: 'data:application/pdf;base64,AAAA' });
  const bag = add('Mochila', daily(), { attachments: [{ id: 'f1', name: 'manual.pdf', type: 'application/pdf', size: 3 }] });
  const sub = add('Estojo', { kind: 'inherit' }, { parentId: bag.id });
  const swim = add('Natação', daily(), { related: [{ text: 'Saco', targetId: bag.id }] });
  store.toggleDone(`${bag.id}|2026-12-01`);
  store.toggleDone(`${sub.id}|2026-12-01`);
  store.setSkip(bag.id, '2026-12-02', true);
  store.deleteTask(bag.id);
  assert.equal(store.task(bag.id), null);
  assert.equal(store.task(sub.id), null);
  assert.equal(store.task(swim.id).related[0].targetId, null);
  assert.deepEqual(Object.keys(store.state.done), []);
  assert.deepEqual(Object.keys(store.state.skips), []);
  assert.equal(await files.get('f1'), undefined);
});

test('pausas: validação, remoção e reativação', () => {
  const { store, add } = newStore();
  const t = add('Aspirar', daily());
  assert.throws(() => store.addPause(t.id, '', null), /início/);
  assert.throws(() => store.addPause(t.id, '2026-12-10', '2026-12-01'), /fim/);
  assert.throws(() => store.addPause('nao-existe', '2026-12-10', null), /encontrada/);
  const p = store.addPause(t.id, '2026-12-01', '2026-12-10');
  store.removePause(t.id, p.id);
  assert.equal(store.task(t.id).pauses.length, 0);

  // Reativar a meio de uma pausa mantém o histórico até à véspera.
  store.addPause(t.id, '2026-12-01', null);
  store.reactivate(t.id, '2026-12-05');
  assert.deepEqual(store.task(t.id).pauses.map((x) => [x.from, x.until]), [['2026-12-01', '2026-12-04']]);
  const keys = getOccurrences(store.state, '2026-12-03', '2026-12-06').map((o) => o.key);
  assert.deepEqual(keys, ['2026-12-05', '2026-12-06']);

  // Reativar no primeiro dia da pausa remove-a por completo.
  store.addPause(t.id, '2026-12-20', null);
  store.reactivate(t.id, '2026-12-20');
  assert.equal(store.task(t.id).pauses.length, 1);

  // Reativar uma ocorrência desativada pontualmente.
  store.setSkip(t.id, '2026-12-08', true);
  store.reactivate(t.id, '2026-12-08');
  assert.equal(Object.keys(store.state.skips).length, 0);
});

test('reativar tarefas da lista da semana', () => {
  const { store, add } = newStore();
  const t = add('Lençóis', weekList());
  store.addPause(t.id, '2026-12-02', null); // quarta-feira: a semana de 30/11 fica desativada
  assert.equal(getOccurrences(store.state, '2026-11-30', '2026-12-06').length, 0);
  store.reactivate(t.id, '2026-12-14', 'week');
  const keys = getOccurrences(store.state, '2026-11-30', '2026-12-27').map((o) => o.key);
  assert.deepEqual(keys, ['2026-12-14', '2026-12-21']);
});

test('concluir e anular a conclusão', () => {
  const { store, add } = newStore();
  const t = add('Loiça', daily());
  const key = `${t.id}|2026-12-01`;
  assert.equal(store.toggleDone(key), true);
  assert.equal(store.toggleDone(key), false);
  assert.equal(store.state.done[key], undefined);
  store.toggleDone(key, true);
  store.toggleDone(key, true);
  assert.equal(store.state.done[key], true);
});

test('presets: criar, editar, desativar e eliminar com as tarefas', () => {
  const { store } = newStore();
  assert.throws(() => store.savePreset({ name: '  ' }), /nome/);
  const p = store.savePreset({ name: 'Férias', description: 'Verão' });
  store.saveTask({ presetId: p.id, title: 'Regar', schedule: daily() });
  store.savePreset({ id: p.id, name: 'Férias de verão', color: '#33b679' });
  assert.equal(store.preset(p.id).name, 'Férias de verão');
  assert.equal(store.preset(p.id).color, '#33b679');
  store.setPresetActive(p.id, false);
  assert.equal(store.preset(p.id).active, false);
  store.deletePreset(p.id);
  assert.equal(store.preset(p.id), null);
  assert.equal(store.state.tasks.length, 0);
});

test('categorias: eliminar deixa as tarefas sem categoria', () => {
  const { store, add } = newStore();
  assert.throws(() => store.saveCategory({ name: '' }), /nome/);
  const c = store.saveCategory({ name: 'Jardim' });
  const t = add('Regar', daily(), { categoryId: c.id });
  store.saveCategory({ id: c.id, name: 'Exterior', color: '#000000', shape: '★' });
  assert.equal(store.category(c.id).name, 'Exterior');
  store.deleteCategory(c.id);
  assert.equal(store.task(t.id).categoryId, null);
});

test('subscritores são avisados de cada alteração', () => {
  const { store, add } = newStore();
  let calls = 0;
  const off = store.subscribe(() => { calls++; });
  add('A', daily());
  assert.equal(calls, 1);
  off();
  add('B', daily());
  assert.equal(calls, 1);
});

test('exportar e importar um preset preserva ligações, subtarefas e anexos', async () => {
  const { store, add, files, presetId } = newStore();
  await files.put({ id: 'f1', name: 'manual.pdf', type: 'application/pdf', size: 3, dataUrl: 'data:application/pdf;base64,AAAA' });
  const cat = store.saveCategory({ name: 'Escola' });
  const bag = add('Mochila', weekly([1, 2, 3, 4, 5]), { categoryId: cat.id, attachments: [{ id: 'f1', name: 'manual.pdf', type: 'application/pdf', size: 3 }] });
  add('Estojo', { kind: 'inherit' }, { parentId: bag.id });
  const swim = add('Natação', weekly([2]), { related: [{ text: 'Saco da natação', targetId: bag.id }] });
  store.addPause(swim.id, '2027-07-01', '2027-08-31');

  const data = JSON.parse(JSON.stringify(await store.exportPreset(presetId)));
  assert.equal(data.format, 'organizador-preset');
  assert.equal(data.tasks.length, 3);
  assert.equal(data.files.length, 1);
  assert.deepEqual(data.categories.map((c) => c.name), ['Escola']);

  // Importar noutra instalação, vazia.
  const target = newStore();
  const imported = await target.store.importPreset(data);
  assert.equal(imported.name, 'As minhas tarefas (2)');
  const tasks = target.store.state.tasks;
  assert.equal(tasks.length, 3);
  const nBag = tasks.find((t) => t.title === 'Mochila');
  const nSub = tasks.find((t) => t.title === 'Estojo');
  const nSwim = tasks.find((t) => t.title === 'Natação');
  assert.notEqual(nBag.id, bag.id, 'os identificadores são renovados');
  assert.equal(nSub.parentId, nBag.id);
  assert.equal(nSwim.related[0].targetId, nBag.id);
  assert.equal(nSwim.pauses.length, 1);
  assert.equal(target.store.category(nBag.categoryId).name, 'Escola');
  const file = await target.files.get(nBag.attachments[0].id);
  assert.equal(file.name, 'manual.pdf');
  assert.notEqual(nBag.attachments[0].id, 'f1');

  // Importar duas vezes cria presets distintos e reutiliza a categoria.
  await target.store.importPreset(data);
  assert.equal(target.store.state.presets.length, 3);
  assert.equal(target.store.state.categories.filter((c) => c.name === 'Escola').length, 1);
});

test('importar presets inválidos dá erros claros', async () => {
  const { store } = newStore();
  const base = () => ({ format: 'organizador-preset', preset: { name: 'X' }, tasks: [] });
  assert.throws(() => validatePreset(null), /válido/);
  assert.throws(() => validatePreset({ format: 'outro' }), /válido/);
  assert.throws(() => validatePreset({ ...base(), preset: { name: '' } }), /nome/);
  assert.throws(() => validatePreset({ ...base(), tasks: 'x' }), /lista/);
  assert.throws(() => validatePreset({ ...base(), tasks: [{ id: 'a' }] }), /título/);
  assert.throws(() => validatePreset({ ...base(), tasks: [{ id: 'a', title: 'A' }, { id: 'a', title: 'B' }] }), /repetidas/);
  assert.throws(() => validatePreset({ ...base(), tasks: [{ id: 'a', title: 'A', parentId: 'z' }] }), /principal/);
  assert.throws(() => validatePreset({ ...base(), tasks: [{ id: 'a', title: 'A', schedule: { kind: 'once', scope: 'day', date: 'amanhã' } }] }), /data/);
  await assert.rejects(store.importPreset({ format: 'nope' }), /válido/);
  assert.equal(store.state.presets.length, 1, 'uma importação falhada não altera nada');
  assert.equal(validatePreset(base()), true);
});

test('cópia de segurança: exportar, apagar tudo e repor', async () => {
  const { store, add, files } = newStore();
  await files.put({ id: 'f9', name: 'guia.txt', type: 'text/plain', size: 2, dataUrl: 'data:text/plain;base64,T0s=' });
  const t = add('Arca', monthList({ interval: 6 }), { attachments: [{ id: 'f9', name: 'guia.txt', type: 'text/plain', size: 2 }] });
  store.toggleDone(`${t.id}|2026-07-01`);
  const backup = JSON.parse(JSON.stringify(await store.exportBackup()));
  await store.reset();
  assert.equal(store.state.tasks.length, 0);
  assert.equal(files.map.size, 0);
  await store.importBackup(backup);
  assert.equal(store.task(t.id).title, 'Arca');
  assert.equal(store.state.done[`${t.id}|2026-07-01`], true);
  assert.equal((await files.get('f9')).name, 'guia.txt');
  await assert.rejects(store.importBackup({ format: 'organizador-preset' }), /cópia de segurança/);
});

test('templates são presets válidos e instaláveis', async () => {
  assert.equal(TEMPLATES.length, 4);
  const { store } = newStore();
  for (const t of TEMPLATES) {
    assert.equal(validatePreset(t.data), true);
    const p = await store.importPreset(t.data);
    assert.equal(p.active, true);
    const mine = store.state.tasks.filter((x) => x.presetId === p.id);
    assert.equal(mine.length, t.data.tasks.length);
    assert.ok(mine.every((x) => !x.categoryId || store.category(x.categoryId)), 'todas as categorias existem');
    assert.ok(mine.filter((x) => x.parentId).every((x) => store.task(x.parentId)), 'todas as subtarefas têm principal');
  }
  assert.deepEqual(store.state.presets.slice(1).map((p) => p.name), ['Semana da criança', 'Limpeza da casa', 'Manutenção de eletrodomésticos', 'Pais recentes: rotinas do bebé']);
  const names = store.state.tasks.map((t) => t.title);
  for (const appliance of ['Máquina de lavar roupa', 'Máquina de lavar loiça', 'Máquina de secar roupa', 'Grelhador a gás', 'Ar condicionado', 'Máquina de café', 'Micro-ondas', 'Forno elétrico', 'Frigorífico', 'Congelador ou arca congeladora', 'Exaustor', 'Aspirador']) {
    assert.ok(names.includes(appliance), `falta ${appliance}`);
  }
});

test('template da criança: a natação acrescenta o saco à mochila só nos dias de treino', async () => {
  const { store } = newStore();
  await store.importPreset(TEMPLATES[0].data);
  const bagOn = (date) => getOccurrences(store.state, date, date).find((o) => o.title === 'Preparar a mochila da escola');
  assert.equal(bagOn('2026-12-01').related.length, 1); // terça: natação
  assert.match(bagOn('2026-12-01').related[0].rel.text, /natação/);
  assert.equal(bagOn('2026-12-02').related.length, 1); // quarta: educação física
  assert.match(bagOn('2026-12-02').related[0].rel.text, /educação física/);
  assert.equal(bagOn('2026-11-30').related.length, 0); // segunda
  assert.equal(bagOn('2026-12-05'), undefined); // sábado: não há mochila
});

test('template de limpeza: periodicidades diária, semanal, mensal, trimestral e semestral', async () => {
  const { store } = newStore();
  await store.importPreset(TEMPLATES[1].data);
  const titles = (from, to, scope) => getOccurrences(store.state, from, to).filter((o) => o.scope === scope).map((o) => o.title);
  assert.ok(titles('2026-12-02', '2026-12-02', 'day').includes('Cozinha: limpeza diária'));
  assert.ok(titles('2026-12-05', '2026-12-05', 'day').includes('Limpar vidros e janelas'), '1.º sábado do mês');
  assert.ok(!titles('2026-12-12', '2026-12-12', 'day').includes('Limpar vidros e janelas'));
  assert.ok(titles('2026-12-01', '2026-12-01', 'week').includes('Mudar os lençóis'));
  assert.ok(titles('2027-01-01', '2027-01-31', 'month').includes('Limpeza profunda trimestral'));
  assert.ok(!titles('2027-02-01', '2027-02-28', 'month').includes('Limpeza profunda trimestral'));
  assert.ok(titles('2027-04-01', '2027-04-30', 'month').includes('Limpeza profunda semestral'));
  assert.ok(titles('2027-01-01', '2027-01-31', 'month').includes('Virar ou rodar o colchão'));
});

test('template de pais recentes: mamadas, fraldas, banho de 3 em 3 dias e introdução alimentar desativada', async () => {
  const { store } = newStore();
  await store.importPreset(TEMPLATES.find((t) => t.id === 'bebe').data);
  const on = (from, to) => getOccurrences(store.state, from, to);
  const day = on('2026-12-01', '2026-12-01');
  const feeds = day.find((o) => o.title.startsWith('Amamentação ou biberão'));
  assert.equal(feeds.subs.length, 8);
  assert.equal(day.find((o) => o.title.startsWith('Mudar a fralda')).subs.length, 8);
  assert.ok(day.some((o) => o.title === 'Extrair leite'));
  assert.ok(day.some((o) => o.title === 'Lavar e esterilizar biberões, tetinas e bomba'));

  const baths = on('2026-12-01', '2026-12-14').filter((o) => o.title === 'Dar banho ao bebé').map((o) => o.key);
  assert.deepEqual(baths, ['2026-12-01', '2026-12-04', '2026-12-07', '2026-12-10', '2026-12-13']);

  // Consultas: a verificação mensal aparece; as consultas por idade ficam à espera de data.
  const month = on('2026-12-01', '2026-12-31').filter((o) => o.scope === 'month').map((o) => o.title);
  assert.ok(month.includes('Confirmar no boletim as próximas consultas e vacinas'));
  const visits = store.state.tasks.filter((t) => /^Consulta (e vacinas )?d/.test(t.title));
  assert.equal(visits.length, 9);
  assert.ok(visits.every((t) => t.schedule.kind === 'none'));

  // A introdução alimentar vem desativada e volta ao ser reativada.
  const solids = 'Refeição de sólidos (sopa, papa ou fruta)';
  assert.equal(day.some((o) => o.title === solids), false);
  const intro = store.state.tasks.find((t) => t.title === 'Introdução alimentar');
  assert.equal(on('2026-12-01', '2026-12-01', ).length, day.length);
  assert.equal(getOccurrences(store.state, '2026-12-01', '2026-12-01', { includeOff: true }).find((o) => o.title === solids).off, 'parent');
  store.reactivate(intro.id, '2026-12-01');
  const after = on('2026-12-01', '2026-12-07');
  assert.equal(after.filter((o) => o.title === solids).length, 7);
  assert.ok(after.some((o) => o.title === 'Introduzir um alimento novo e registar a reação'));
  assert.equal(on('2026-11-30', '2026-11-30').some((o) => o.title === solids), false, 'antes da reativação continua desativada');
});

test('checklists do dia, da semana e do mês', () => {
  const { store, add } = newStore();
  const t = add('Pequeno-almoço', daily({ time: '07:30' }));
  add('Aspirar', weekly([2]));
  add('Lençóis', weekList());
  add('Vidros', monthList());
  const day = buildChecklist(store.state, 'day', '2026-12-01');
  assert.equal(day.title, 'Terça-feira, 1 de dezembro de 2026');
  assert.deepEqual(day.sections.map((s) => s.title), ['Com hora marcada', 'Ao longo do dia', 'Tarefas da semana', 'Tarefas do mês']);
  const week = buildChecklist(store.state, 'week', '2026-12-01');
  assert.equal(week.sections[0].title, 'Durante a semana');
  assert.equal(week.sections[1].title, 'Segunda-feira, 30 nov');
  assert.equal(week.sections.length, 9);
  assert.equal(week.sections.at(-1).title, 'Tarefas do mês');
  const month = buildChecklist(store.state, 'month', '2026-12-01');
  assert.equal(month.sections[0].title, 'Durante o mês');
  assert.equal(month.sections[1].title, 'Semana 49 (30 nov – 6 dez)');
  assert.equal(month.sections.filter((s) => s.id.startsWith('day-')).length, 31);
  store.toggleDone(`${t.id}|2026-12-01`);
  assert.deepEqual(countItems(buildChecklist(store.state, 'day', '2026-12-01')), { total: 4, done: 1 });
  assert.deepEqual(buildChecklist(store.state, 'day', '2020-01-01').sections, []);
});

test('exportação em Markdown, texto e CSV', () => {
  const { store, add } = newStore();
  const p = add('Preparar mochila', daily({ time: '07:50' }));
  const s = add('Estojo; "completo"', { kind: 'inherit' }, { parentId: p.id });
  add('Natação', daily(), { related: [{ text: 'Saco da natação', targetId: p.id }] });
  store.toggleDone(`${s.id}|2026-12-01`);
  const cl = buildChecklist(store.state, 'day', '2026-12-01');

  const md = toMarkdown(cl);
  assert.match(md, /^# Terça-feira, 1 de dezembro de 2026/);
  assert.match(md, /## Com hora marcada/);
  assert.match(md, /- \[ \] 07:50 Preparar mochila/);
  assert.match(md, / {2}- \[x\] Estojo; "completo"/);
  assert.match(md, / {2}- \[ \] Saco da natação \(Natação\)/);

  const txt = toText(cl);
  assert.match(txt, /^TERÇA-FEIRA, 1 DE DEZEMBRO DE 2026\n=+\n/);
  assert.match(txt, /\[ \] 07:50 Preparar mochila\n {4}\[x\] Estojo/);

  const csv = toCSV(cl);
  assert.equal(csv.charCodeAt(0), 0xfeff, 'BOM para abrir com acentos nas folhas de cálculo');
  const lines = csv.slice(1).trim().split('\r\n');
  assert.equal(lines[0], 'Secção;Data;Hora;Tarefa;Subtarefa;Categoria;Preset;Concluída');
  assert.equal(lines[1], 'Com hora marcada;01/12/2026;07:50;Preparar mochila;;;As minhas tarefas;Não');
  assert.equal(lines[2], 'Com hora marcada;01/12/2026;07:50;Preparar mochila;"Estojo; ""completo""";;As minhas tarefas;Sim');

  const empty = buildChecklist(store.state, 'day', '2020-01-01');
  assert.match(toMarkdown(empty), /Sem tarefas neste período/);
  assert.match(toText(empty), /Sem tarefas neste período/);
});

test('tarefas desativadas ficam fora das exportações', () => {
  const { store, add } = newStore();
  const t = add('Aspirar', daily());
  add('Varrer', daily());
  store.setSkip(t.id, '2026-12-01', true);
  const md = toMarkdown(buildChecklist(store.state, 'day', '2026-12-01', { includeOff: true }));
  assert.doesNotMatch(md, /Aspirar/);
  assert.match(md, /Varrer/);
});
