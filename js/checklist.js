// Builds to-do checklists for a day, week or month and exports them as text.

import {
  addDays, cap, dow, eachDay, fmtDayMonth, fmtPeriod, fmtShort, monthStart, periodEnd, periodKey, weekNumber, WEEKDAYS,
} from './dates.js';
import { getOccurrences, isRoutine } from './engine.js';

/** Turns an occurrence into a display item with its nested checklist. */
export function toItem(state, occ) {
  const task = occ.task;
  const category = state.categories.find((c) => c.id === task.categoryId) || null;
  const preset = state.presets.find((p) => p.id === task.presetId) || null;
  const children = [
    ...occ.subs.map((s) => ({ kind: 'sub', id: s.task.id, key: occ.key, scope: occ.scope, title: s.task.title, doneKey: s.doneKey, done: !!state.done[s.doneKey], off: s.off })),
    ...occ.related.map((r) => ({ kind: 'rel', id: r.rel.id, key: r.date, scope: 'day', title: r.rel.text, note: r.source.title, doneKey: r.doneKey, done: !!state.done[r.doneKey], off: r.off })),
  ];
  return {
    type: occ.type, id: occ.id, taskId: task.id, key: occ.key, scope: occ.scope,
    title: occ.type === 'task' && occ.parent ? `${occ.parent.title} › ${occ.title}` : occ.title,
    note: occ.type === 'related' ? task.title : '',
    time: occ.time, duration: occ.duration,
    doneKey: occ.doneKey, done: !!state.done[occ.doneKey], off: occ.off,
    category, preset, color: (category && category.color) || (preset && preset.color) || '#616161',
    shape: (category && category.shape) || '●',
    materials: occ.type === 'task' ? task.materials : [],
    daily: occ.type === 'task' && isRoutine(task),
    children,
  };
}

/**
 * A week can straddle two months. Its month list is the one of the month that
 * holds most of its days, so month tasks are never shown twice.
 */
export function weekMonth(weekKey) {
  return monthStart(addDays(weekKey, 3));
}

/** Display items for the period containing `date`. */
export function periodItems(state, scope, date, opts = {}) {
  const key = periodKey(scope, date);
  const end = periodEnd(scope, key);
  let list = getOccurrences(state, key, end, opts).map((o) => toItem(state, o));
  if (scope === 'week') list = list.filter((i) => i.scope !== 'month' || i.key === weekMonth(key));
  return { key, end, list };
}

/**
 * Checklist for the period containing `date`.
 * Returns { scope, key, title, sections: [{ id, title, items }] }.
 */
export function buildChecklist(state, scope, date, opts = {}) {
  const { key, end, list: items } = periodItems(state, scope, date, opts);
  const sections = [];
  const push = (id, title, list) => { if (list.length) sections.push({ id, title, items: list }); };
  const ofScope = (s) => items.filter((i) => i.scope === s);

  if (scope === 'day') {
    const day = ofScope('day');
    push('timed', 'Com hora marcada', day.filter((i) => i.time));
    push('day', 'Ao longo do dia', day.filter((i) => !i.time));
    push('week', 'Tarefas da semana', ofScope('week'));
    push('month', 'Tarefas do mês', ofScope('month'));
  } else {
    if (scope === 'month') {
      push('month', 'Durante o mês', ofScope('month'));
      const weeks = [...new Set(ofScope('week').map((i) => i.key))].sort();
      for (const w of weeks) {
        push(`week-${w}`, `Semana ${weekNumber(w)} (${fmtDayMonth(w)} – ${fmtDayMonth(addDays(w, 6))})`, items.filter((i) => i.scope === 'week' && i.key === w));
      }
    } else {
      push('week', 'Durante a semana', ofScope('week'));
    }
    for (const d of eachDay(key, end)) {
      push(`day-${d}`, `${cap(WEEKDAYS[dow(d)])}, ${fmtDayMonth(d)}`, items.filter((i) => i.scope === 'day' && i.key === d));
    }
    if (scope === 'week') push('month', 'Tarefas do mês', ofScope('month'));
  }
  return { scope, key, end, title: fmtPeriod(scope, key), sections };
}

export function countItems(checklist) {
  let total = 0;
  let done = 0;
  for (const s of checklist.sections) {
    for (const i of s.items) {
      if (i.off) continue;
      total++;
      if (i.done) done++;
    }
  }
  return { total, done };
}

const box = (done) => (done ? '[x]' : '[ ]');
const label = (i) => `${i.time ? `${i.time} ` : ''}${i.title}${i.note ? ` (${i.note})` : ''}`;

export function toMarkdown(checklist) {
  const out = [`# ${checklist.title}`, ''];
  for (const s of checklist.sections) {
    out.push(`## ${s.title}`, '');
    for (const i of s.items.filter((x) => !x.off)) {
      out.push(`- ${box(i.done)} ${label(i)}`);
      for (const c of i.children.filter((x) => !x.off)) out.push(`  - ${box(c.done)} ${c.title}${c.note ? ` (${c.note})` : ''}`);
    }
    out.push('');
  }
  if (!checklist.sections.length) out.push('Sem tarefas neste período.', '');
  return out.join('\n');
}

export function toText(checklist) {
  const out = [checklist.title.toUpperCase(), '='.repeat(checklist.title.length), ''];
  for (const s of checklist.sections) {
    out.push(s.title, '-'.repeat(s.title.length));
    for (const i of s.items.filter((x) => !x.off)) {
      out.push(`${box(i.done)} ${label(i)}`);
      for (const c of i.children.filter((x) => !x.off)) out.push(`    ${box(c.done)} ${c.title}${c.note ? ` (${c.note})` : ''}`);
    }
    out.push('');
  }
  if (!checklist.sections.length) out.push('Sem tarefas neste período.', '');
  return out.join('\n');
}

const csvCell = (v) => {
  const s = String(v == null ? '' : v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Semicolon-separated, which is what spreadsheet apps expect in Portuguese locales. */
export function toCSV(checklist) {
  const rows = [['Secção', 'Data', 'Hora', 'Tarefa', 'Subtarefa', 'Categoria', 'Preset', 'Concluída']];
  for (const s of checklist.sections) {
    for (const i of s.items.filter((x) => !x.off)) {
      const base = [s.title, fmtShort(i.key), i.time || '', label({ ...i, time: null })];
      const tail = [i.category ? i.category.name : '', i.preset ? i.preset.name : ''];
      rows.push([...base, '', ...tail, i.done ? 'Sim' : 'Não']);
      for (const c of i.children.filter((x) => !x.off)) rows.push([...base, c.title, ...tail, c.done ? 'Sim' : 'Não']);
    }
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
