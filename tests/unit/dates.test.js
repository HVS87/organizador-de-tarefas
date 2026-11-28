import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../js/dates.js';

test('isDate aceita apenas datas reais', () => {
  assert.equal(D.isDate('2026-02-28'), true);
  assert.equal(D.isDate('2026-02-30'), false);
  assert.equal(D.isDate('2026-2-3'), false);
  assert.equal(D.isDate(''), false);
  assert.equal(D.isDate(null), false);
  assert.equal(D.isDate('2028-02-29'), true);
});

test('addDays atravessa meses, anos e mudanças de hora', () => {
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(D.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(D.addDays('2026-03-28', 2), '2026-03-30'); // mudança para a hora de verão
  assert.equal(D.addDays('2026-10-24', 2), '2026-10-26'); // mudança para a hora de inverno
  assert.equal(D.diffDays('2026-01-01', '2026-12-31'), 364);
});

test('a semana começa à segunda-feira', () => {
  assert.equal(D.dow('2026-11-28'), 6);
  assert.equal(D.weekStart('2026-11-28'), '2026-11-23');
  assert.equal(D.weekStart('2026-11-23'), '2026-11-23');
  assert.equal(D.weekStart('2026-11-29'), '2026-11-23');
  assert.equal(D.weekEnd('2026-11-25'), '2026-11-29');
  assert.equal(D.weekStart('2027-01-01'), '2026-12-28');
});

test('meses: início, fim, soma e diferença', () => {
  assert.equal(D.monthStart('2026-11-28'), '2026-11-01');
  assert.equal(D.monthEnd('2026-02-10'), '2026-02-28');
  assert.equal(D.monthEnd('2028-02-10'), '2028-02-29');
  assert.equal(D.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(D.addMonths('2026-11-15', 2), '2027-01-15');
  assert.equal(D.addMonths('2026-01-15', -1), '2025-12-15');
  assert.equal(D.diffMonths('2026-11-30', '2027-02-01'), 3);
  assert.equal(D.daysInMonth(2026, 2), 28);
});

test('número da semana ISO', () => {
  assert.equal(D.weekNumber('2026-01-01'), 1);
  assert.equal(D.weekNumber('2026-11-28'), 48);
  assert.equal(D.weekNumber('2026-12-31'), 53);
  assert.equal(D.weekNumber('2027-01-03'), 53);
  assert.equal(D.weekNumber('2027-01-04'), 1);
});

test('chaves e fins de período', () => {
  assert.equal(D.periodKey('day', '2026-11-28'), '2026-11-28');
  assert.equal(D.periodKey('week', '2026-11-28'), '2026-11-23');
  assert.equal(D.periodKey('month', '2026-11-28'), '2026-11-01');
  assert.equal(D.periodEnd('week', '2026-11-23'), '2026-11-29');
  assert.equal(D.periodEnd('month', '2026-11-01'), '2026-11-30');
  assert.deepEqual(D.eachDay('2026-02-27', '2026-03-01'), ['2026-02-27', '2026-02-28', '2026-03-01']);
});

test('formatação em português', () => {
  assert.equal(D.fmtShort('2026-03-05'), '05/03/2026');
  assert.equal(D.fmtLong('2026-11-28'), 'sábado, 28 de novembro de 2026');
  assert.equal(D.fmtMonth('2026-03-05'), 'março de 2026');
  assert.equal(D.fmtWeek('2026-11-25'), '23 – 29 de novembro de 2026');
  assert.equal(D.fmtWeek('2026-11-30'), '30 nov – 6 dez de 2026');
  assert.equal(D.fmtWeek('2026-12-30'), '28 dez 2026 – 3 jan 2027');
  assert.equal(D.fmtPeriod('week', '2026-11-23'), 'Semana 48 · 23 – 29 de novembro de 2026');
  assert.equal(D.fmtPeriod('month', '2026-11-01'), 'Novembro de 2026');
});

test('horas e minutos', () => {
  assert.equal(D.timeToMinutes('07:30'), 450);
  assert.equal(D.timeToMinutes(''), null);
  assert.equal(D.minutesToTime(450), '07:30');
  assert.equal(D.minutesToTime(1440), '00:00');
});
