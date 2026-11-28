import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describePause, describeSchedule, getOccurrences, getPeriod, isDailyRoutine, isNthWeekday, nextOccurrences,
  normalizeSchedule, occursAt, suspension,
} from '../../js/engine.js';
import { eachDay } from '../../js/dates.js';
import { daily, monthList, newStore, weekList, weekly } from './helpers.js';

const days = (s, from, to) => eachDay(from, to).filter((d) => occursAt(normalizeSchedule(s), d));
const monthly = (extra) => ({ kind: 'recurring', scope: 'day', freq: 'monthly', start: '2026-01-01', ...extra });

test('pontual: dia, semana e mês', () => {
  assert.deepEqual(days({ kind: 'once', scope: 'day', date: '2026-12-10' }, '2026-12-01', '2026-12-31'), ['2026-12-10']);
  const w = normalizeSchedule({ kind: 'once', scope: 'week', date: '2026-12-10' });
  assert.equal(occursAt(w, '2026-12-07'), true);
  assert.equal(occursAt(w, '2026-12-14'), false);
  const m = normalizeSchedule({ kind: 'once', scope: 'month', date: '2026-12-10' });
  assert.equal(occursAt(m, '2026-12-01'), true);
  assert.equal(occursAt(m, '2027-01-01'), false);
});

test('sem agendamento e herdado nunca ocorrem sozinhos', () => {
  assert.equal(occursAt({ kind: 'none' }, '2026-12-10'), false);
  assert.equal(occursAt({ kind: 'inherit' }, '2026-12-10'), false);
  assert.equal(occursAt(null, '2026-12-10'), false);
});

test('diária com intervalo, início e fim', () => {
  assert.equal(days(daily(), '2026-12-01', '2026-12-07').length, 7);
  assert.deepEqual(days(daily({ interval: 3, start: '2026-12-01' }), '2026-12-01', '2026-12-10'), ['2026-12-01', '2026-12-04', '2026-12-07', '2026-12-10']);
  assert.deepEqual(days(daily({ start: '2026-12-05', end: '2026-12-07' }), '2026-12-01', '2026-12-10'), ['2026-12-05', '2026-12-06', '2026-12-07']);
});

test('semanal em dias escolhidos e de duas em duas semanas', () => {
  assert.deepEqual(days(weekly([2, 4]), '2026-11-30', '2026-12-06'), ['2026-12-01', '2026-12-03']);
  const alt = weekly([1], { interval: 2, start: '2026-11-30' });
  assert.deepEqual(days(alt, '2026-11-30', '2026-12-31'), ['2026-11-30', '2026-12-14', '2026-12-28']);
  // sem dias escolhidos usa o dia da semana do início
  assert.deepEqual(normalizeSchedule({ kind: 'recurring', scope: 'day', freq: 'weekly', start: '2026-12-02' }).weekdays, [3]);
  // um início a meio da semana não inclui os dias anteriores
  assert.deepEqual(days(weekly([1, 5], { start: '2026-12-02' }), '2026-11-30', '2026-12-08'), ['2026-12-04', '2026-12-07']);
});

test('mensal em dia certo, com meses curtos e último dia', () => {
  const s = monthly({ monthMode: 'day', monthDay: 31 });
  assert.deepEqual(days(s, '2026-01-01', '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepEqual(days({ ...s, monthDay: -1 }, '2028-02-01', '2028-03-31'), ['2028-02-29', '2028-03-31']);
  assert.deepEqual(days({ ...s, monthDay: 5, interval: 2 }, '2026-01-01', '2026-06-30'), ['2026-01-05', '2026-03-05', '2026-05-05']);
});

test('mensal na 1.ª segunda-feira e na última sexta-feira', () => {
  const first = monthly({ monthMode: 'nth', nth: 1, nthWeekday: 1 });
  assert.deepEqual(days(first, '2026-11-01', '2027-02-28'), ['2026-11-02', '2026-12-07', '2027-01-04', '2027-02-01']);
  assert.deepEqual(days({ ...first, nth: -1, nthWeekday: 5 }, '2026-11-01', '2026-12-31'), ['2026-11-27', '2026-12-25']);
  assert.deepEqual(days({ ...first, nth: 3, nthWeekday: 3 }, '2026-12-01', '2026-12-31'), ['2026-12-16']);
  assert.equal(isNthWeekday('2026-12-07', 1, 1), true);
  assert.equal(isNthWeekday('2026-12-14', 1, 1), false);
  assert.equal(isNthWeekday('2026-12-28', -1, 1), true);
  assert.equal(isNthWeekday('2026-12-28', 4, 1), true);
  assert.equal(isNthWeekday('2026-12-21', -1, 1), false);
});

test('anual, incluindo 29 de fevereiro', () => {
  const s = { kind: 'recurring', scope: 'day', freq: 'yearly', start: '2024-02-29' };
  assert.deepEqual(days(s, '2026-02-01', '2026-03-31'), ['2026-02-28']);
  assert.deepEqual(days(s, '2028-02-01', '2028-03-31'), ['2028-02-29']);
  assert.deepEqual(days({ ...s, start: '2026-06-10', interval: 2 }, '2027-06-01', '2028-06-30'), ['2028-06-10']);
});

test('listas da semana e do mês com intervalos', () => {
  const w = normalizeSchedule(weekList({ interval: 2, start: '2026-12-02' }));
  assert.equal(occursAt(w, '2026-11-30'), true);
  assert.equal(occursAt(w, '2026-12-07'), false);
  assert.equal(occursAt(w, '2026-12-14'), true);
  assert.equal(occursAt(w, '2026-11-23'), false);
  const q = normalizeSchedule(monthList({ interval: 3, start: '2026-01-15' }));
  assert.deepEqual(['2026-01-01', '2026-02-01', '2026-04-01', '2026-07-01', '2027-01-01'].map((k) => occursAt(q, k)), [true, false, true, true, true]);
  const ended = normalizeSchedule(monthList({ end: '2026-03-15' }));
  assert.equal(occursAt(ended, '2026-03-01'), true);
  assert.equal(occursAt(ended, '2026-04-01'), false);
});

test('a normalização descarta a hora fora do âmbito de dia', () => {
  const s = normalizeSchedule(weekList({ time: '10:00', interval: 0 }));
  assert.equal(s.time, undefined);
  assert.equal(s.interval, 1);
  assert.deepEqual(normalizeSchedule(undefined), { kind: 'none' });
  assert.equal(normalizeSchedule({ kind: 'once', scope: 'day', date: '2026-01-01', time: '09:00' }).duration, 30);
});

test('ocorrências ordenadas por hora e depois por título', () => {
  const { store, add } = newStore();
  add('Zebra', daily());
  add('Banho', daily({ time: '20:00' }));
  add('Almoço', daily({ time: '13:00' }));
  add('Abelha', daily());
  const occ = getOccurrences(store.state, '2026-12-01', '2026-12-01');
  assert.deepEqual(occ.map((o) => o.title), ['Almoço', 'Banho', 'Abelha', 'Zebra']);
});

test('períodos: tarefas do dia, da semana e do mês', () => {
  const { store, add } = newStore();
  add('Dia', daily());
  add('Semana', weekList());
  add('Mês', monthList());
  const day = getPeriod(store.state, 'day', '2026-12-02');
  assert.equal(day.day.length, 1);
  assert.equal(day.week.length, 1);
  assert.equal(day.week[0].key, '2026-11-30');
  assert.equal(day.month[0].key, '2026-12-01');
  const week = getPeriod(store.state, 'week', '2026-12-02');
  assert.equal(week.day.length, 7);
  assert.equal(week.week.length, 1);
  const month = getPeriod(store.state, 'month', '2026-12-02');
  assert.equal(month.day.length, 31);
  assert.equal(month.week.length, 5);
  assert.equal(month.month.length, 1);
});

test('subtarefas herdadas acompanham a principal; com agenda própria são independentes', () => {
  const { store, add } = newStore();
  const p = add('Máquina de café', weekly([1]));
  add('Limpar bico', { kind: 'inherit' }, { parentId: p.id });
  add('Descalcificar', monthList({ interval: 2 }), { parentId: p.id });
  const occ = getOccurrences(store.state, '2026-12-07', '2026-12-13');
  const main = occ.find((o) => o.title === 'Máquina de café');
  assert.equal(main.key, '2026-12-07');
  assert.deepEqual(main.subs.map((s) => s.task.title), ['Limpar bico']);
  assert.equal(occ.some((o) => o.title === 'Descalcificar'), false);
  const jan = getOccurrences(store.state, '2027-01-01', '2027-01-31');
  const own = jan.find((o) => o.title === 'Descalcificar');
  assert.equal(own.scope, 'month');
  assert.equal(own.parent.title, 'Máquina de café');
});

test('tarefa agrupadora sem agendamento não aparece, mas as subtarefas sim', () => {
  const { store, add } = newStore();
  const p = add('Forno', { kind: 'none' });
  add('Limpar vidro', weekList(), { parentId: p.id });
  const occ = getOccurrences(store.state, '2026-12-01', '2026-12-01');
  assert.deepEqual(occ.map((o) => o.title), ['Limpar vidro']);
});

test('tarefa conexa junta-se à tarefa-alvo no mesmo dia', () => {
  const { store, add } = newStore();
  const bag = add('Preparar mochila', weekly([1, 2, 3, 4, 5], { time: '07:50' }));
  add('Natação', weekly([2, 4], { time: '17:45' }), { related: [{ text: 'Levar saco da natação', targetId: bag.id, offsetDays: 0 }] });
  const tue = getOccurrences(store.state, '2026-12-01', '2026-12-01');
  const host = tue.find((o) => o.title === 'Preparar mochila');
  assert.deepEqual(host.related.map((r) => r.rel.text), ['Levar saco da natação']);
  assert.equal(host.related[0].source.title, 'Natação');
  assert.equal(tue.some((o) => o.type === 'related'), false);
  const wed = getOccurrences(store.state, '2026-12-02', '2026-12-02');
  assert.equal(wed.find((o) => o.title === 'Preparar mochila').related.length, 0);
});

test('tarefa conexa independente e com desfasamento de dias', () => {
  const { store, add } = newStore();
  add('Passeio', { kind: 'once', scope: 'day', date: '2026-12-05' }, {
    related: [{ text: 'Preparar lanche', offsetDays: -1 }, { text: 'Lavar roupa', offsetDays: 1 }],
  });
  const fri = getOccurrences(store.state, '2026-12-04', '2026-12-04');
  assert.deepEqual(fri.map((o) => [o.type, o.title]), [['related', 'Preparar lanche']]);
  const sun = getOccurrences(store.state, '2026-12-06', '2026-12-06');
  assert.deepEqual(sun.map((o) => o.title), ['Lavar roupa']);
  assert.equal(sun[0].doneKey.endsWith('|2026-12-06'), true);
});

test('tarefa conexa fica independente quando a tarefa-alvo não ocorre nesse dia', () => {
  const { store, add } = newStore();
  const bag = add('Preparar mochila', weekly([1, 2, 3, 4, 5]));
  add('Torneio', { kind: 'once', scope: 'day', date: '2026-12-05' }, { related: [{ text: 'Levar equipamento', targetId: bag.id }] });
  const sat = getOccurrences(store.state, '2026-12-05', '2026-12-05');
  assert.deepEqual(sat.map((o) => `${o.type}:${o.title}`).sort(), ['related:Levar equipamento', 'task:Torneio']);
});

test('desativar uma ocorrência não afeta as outras', () => {
  const { store, add } = newStore();
  const t = add('Aspirar', daily());
  store.setSkip(t.id, '2026-12-02', true);
  assert.equal(suspension(store.state, t, '2026-12-02'), 'skip');
  const occ = getOccurrences(store.state, '2026-12-01', '2026-12-03');
  assert.deepEqual(occ.map((o) => o.key), ['2026-12-01', '2026-12-03']);
  const all = getOccurrences(store.state, '2026-12-01', '2026-12-03', { includeOff: true });
  assert.deepEqual(all.map((o) => o.off), [null, 'skip', null]);
  store.setSkip(t.id, '2026-12-02', false);
  assert.equal(getOccurrences(store.state, '2026-12-01', '2026-12-03').length, 3);
});

test('pausa até uma data e pausa sem fim', () => {
  const { store, add } = newStore();
  const a = add('Regar', daily());
  const b = add('Varrer', daily());
  store.addPause(a.id, '2026-12-02', '2026-12-04');
  store.addPause(b.id, '2026-12-03', null);
  const keys = (title) => getOccurrences(store.state, '2026-12-01', '2026-12-06').filter((o) => o.title === title).map((o) => o.key);
  assert.deepEqual(keys('Regar'), ['2026-12-01', '2026-12-05', '2026-12-06']);
  assert.deepEqual(keys('Varrer'), ['2026-12-01', '2026-12-02']);
  assert.equal(getOccurrences(store.state, '2027-06-01', '2027-06-01').some((o) => o.title === 'Varrer'), false);
});

test('pausas em tarefas da semana e do mês usam o período', () => {
  const { store, add } = newStore();
  const w = add('Lençóis', weekList());
  const m = add('Vidros', monthList());
  store.addPause(w.id, '2026-12-09', '2026-12-16');
  store.addPause(m.id, '2026-12-15', '2027-01-10');
  const occ = getOccurrences(store.state, '2026-11-30', '2027-02-28');
  assert.deepEqual(occ.filter((o) => o.title === 'Lençóis').map((o) => o.key).slice(0, 3), ['2026-11-30', '2026-12-21', '2026-12-28']);
  assert.deepEqual(occ.filter((o) => o.title === 'Vidros').map((o) => o.key), ['2026-11-01', '2027-02-01']);
});

test('desativar subtarefas herdadas, e subtarefas quando a principal é pausada', () => {
  const { store, add } = newStore();
  const p = add('Banho', daily());
  const s1 = add('Lavar cabelo', { kind: 'inherit' }, { parentId: p.id });
  const s2 = add('Cortar unhas', weekList(), { parentId: p.id });
  store.setSkip(s1.id, '2026-12-01', true);
  let occ = getOccurrences(store.state, '2026-12-01', '2026-12-02');
  assert.deepEqual(occ.filter((o) => o.title === 'Banho').map((o) => o.subs.length), [0, 1]);
  store.addPause(p.id, '2026-11-01', null);
  occ = getOccurrences(store.state, '2026-12-01', '2026-12-02');
  assert.equal(occ.length, 0, 'a pausa da principal desativa também as subtarefas com agenda própria');
  const all = getOccurrences(store.state, '2026-12-01', '2026-12-01', { includeOff: true });
  assert.equal(all.find((o) => o.id === s2.id).off, 'parent');
  assert.equal(all.find((o) => o.id === p.id).subs[0].off, 'parent');
});

test('desativar uma tarefa conexa, pontualmente ou por período', () => {
  const { store, add } = newStore();
  const bag = add('Mochila', daily());
  const swim = add('Natação', daily(), { related: [{ text: 'Saco', targetId: bag.id }] });
  const rel = swim.related[0];
  store.setSkip(rel.id, '2026-12-01', true);
  store.addPause(rel.id, '2026-12-03', '2026-12-03');
  const occ = getOccurrences(store.state, '2026-12-01', '2026-12-04').filter((o) => o.title === 'Mochila');
  assert.deepEqual(occ.map((o) => o.related.length), [0, 1, 0, 1]);
  store.setSkip(swim.id, '2026-12-02', true);
  assert.equal(getOccurrences(store.state, '2026-12-02', '2026-12-02').find((o) => o.title === 'Mochila').related.length, 0);
});

test('presets desativados e seleção explícita de presets', () => {
  const { store, add, presetId } = newStore();
  add('A', daily());
  const other = store.savePreset({ name: 'Outro' });
  store.saveTask({ presetId: other.id, title: 'B', schedule: daily() });
  assert.equal(getOccurrences(store.state, '2026-12-01', '2026-12-01').length, 2);
  store.setPresetActive(other.id, false);
  assert.deepEqual(getOccurrences(store.state, '2026-12-01', '2026-12-01').map((o) => o.title), ['A']);
  assert.deepEqual(getOccurrences(store.state, '2026-12-01', '2026-12-01', { presetIds: [other.id] }).map((o) => o.title), ['B']);
  assert.equal(getOccurrences(store.state, '2026-12-01', '2026-12-01', { presetIds: [presetId, other.id] }).length, 2);
  assert.equal(getOccurrences(store.state, '2026-12-01', '2026-12-01', { presetIds: [] }).length, 0);
});

test('próximas ocorrências ignoram períodos desativados', () => {
  const { store, add } = newStore();
  const t = add('Treino', weekly([2, 4]));
  store.setSkip(t.id, '2026-12-03', true);
  assert.deepEqual(nextOccurrences(store.state, t, '2026-12-01', 3), ['2026-12-01', '2026-12-08', '2026-12-10']);
  const once = add('Consulta', { kind: 'once', scope: 'day', date: '2026-12-20' });
  assert.deepEqual(nextOccurrences(store.state, once, '2026-12-01', 3), ['2026-12-20']);
  assert.deepEqual(nextOccurrences(store.state, once, '2026-12-21', 3), []);
  const sub = add('Aquecimento', { kind: 'inherit' }, { parentId: t.id });
  assert.equal(nextOccurrences(store.state, sub, '2026-12-01', 1)[0], '2026-12-01');
});

test('rotina diária', () => {
  assert.equal(isDailyRoutine({ schedule: normalizeSchedule(daily()) }), true);
  assert.equal(isDailyRoutine({ schedule: normalizeSchedule(daily({ interval: 2 })) }), false);
  assert.equal(isDailyRoutine({ schedule: normalizeSchedule(weekly([1])) }), false);
});

test('descrições em português', () => {
  const d = (s) => describeSchedule(normalizeSchedule(s));
  assert.equal(d({ kind: 'none' }), 'Sem agendamento');
  assert.equal(d({ kind: 'inherit' }), 'Com a tarefa principal');
  assert.equal(d({ kind: 'once', scope: 'day', date: '2026-12-10', time: '09:30' }), 'Uma vez, em 10/12/2026 às 09:30');
  assert.equal(d(daily()), 'Todos os dias');
  assert.equal(d(daily({ interval: 2, time: '08:00' })), 'A cada 2 dias às 08:00');
  assert.equal(d(weekly([4, 2])), 'Semanal: ter, qui');
  assert.equal(d(weekly([1], { interval: 2 })), 'A cada 2 semanas: seg');
  assert.equal(d(monthly({ monthMode: 'nth', nth: 1, nthWeekday: 1 })), 'Mensal: 1.ª segunda-feira');
  assert.equal(d(monthly({ monthMode: 'nth', nth: -1, nthWeekday: 6 })), 'Mensal: último sábado');
  assert.equal(d(monthly({ monthMode: 'day', monthDay: -1 })), 'Mensal: último dia');
  assert.equal(d(monthly({ monthMode: 'day', monthDay: 5, end: '2026-06-30' })), 'Mensal: dia 5 (até 30/06/2026)');
  assert.equal(d(weekList()), 'Todas as semanas (lista da semana)');
  assert.equal(d(monthList({ interval: 3 })), 'Trimestral (lista do mês)');
  assert.equal(d(monthList({ interval: 6 })), 'Semestral (lista do mês)');
  assert.equal(d({ kind: 'recurring', scope: 'day', freq: 'yearly', start: '2026-03-08' }), 'Anual: 8 de março');
  assert.equal(describePause({ from: '2026-12-01', until: '2026-12-05' }), 'Desativada de 01/12/2026 a 05/12/2026');
  assert.equal(describePause({ from: '2026-12-01', until: null }), 'Desativada desde 01/12/2026, até reativar');
});
