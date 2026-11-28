// Scheduling engine: decides when tasks happen, applies deactivations and
// connects related tasks. Pure functions over the plain state object.

import {
  addDays, addMonths, daysInMonth, diffDays, diffMonths, dow, fmtShort, monthStart,
  parts, periodEnd, periodKey, weekStart, WEEKDAYS, WEEKDAYS_SHORT, MONTHS, WEEK_ORDER,
} from './dates.js';

export const SCOPES = ['day', 'week', 'month'];

export function defaultSchedule() {
  return { kind: 'none' };
}

/** Fills in missing fields so the rest of the engine can trust the shape. */
export function normalizeSchedule(s) {
  if (!s || !s.kind || s.kind === 'none') return { kind: 'none' };
  if (s.kind === 'inherit') return { kind: 'inherit' };
  const scope = SCOPES.includes(s.scope) ? s.scope : 'day';
  const out = { kind: s.kind, scope };
  if (scope === 'day' && s.time) {
    out.time = s.time;
    out.duration = Math.max(5, Number(s.duration) || 30);
  }
  if (s.kind === 'once') {
    out.date = s.date;
    return out;
  }
  out.start = s.start;
  if (s.end) out.end = s.end;
  out.interval = Math.max(1, Math.floor(Number(s.interval) || 1));
  if (scope === 'day') {
    out.freq = ['daily', 'weekly', 'monthly', 'yearly'].includes(s.freq) ? s.freq : 'daily';
    if (out.freq === 'weekly') {
      const wd = Array.isArray(s.weekdays) ? [...new Set(s.weekdays.map(Number))].filter((n) => n >= 0 && n <= 6) : [];
      out.weekdays = wd.length ? wd.sort((a, b) => a - b) : [dow(s.start)];
    }
    if (out.freq === 'monthly') {
      out.monthMode = s.monthMode === 'nth' ? 'nth' : 'day';
      if (out.monthMode === 'day') {
        out.monthDay = Number(s.monthDay) || parts(s.start).d;
      } else {
        out.nth = Number(s.nth) || 1;
        out.nthWeekday = s.nthWeekday == null ? dow(s.start) : Number(s.nthWeekday);
      }
    }
  }
  return out;
}

/** Does date fall on the nth (1..4, or -1 for last) given weekday of its month? */
export function isNthWeekday(date, nth, weekday) {
  if (dow(date) !== weekday) return false;
  const { y, m, d } = parts(date);
  if (nth === -1) return d + 7 > daysInMonth(y, m);
  return Math.ceil(d / 7) === nth;
}

/** True when the schedule produces an occurrence whose period starts at key. */
export function occursAt(schedule, key) {
  const s = schedule;
  if (!s || s.kind === 'none' || s.kind === 'inherit') return false;
  const scope = s.scope || 'day';
  if (s.kind === 'once') return !!s.date && periodKey(scope, s.date) === key;
  if (!s.start) return false;
  const startKey = periodKey(scope, s.start);
  if (key < startKey) return false;
  if (s.end && key > s.end) return false;
  const interval = s.interval || 1;
  if (scope === 'week') return (diffDays(startKey, key) / 7) % interval === 0;
  if (scope === 'month') return diffMonths(startKey, key) % interval === 0;

  switch (s.freq) {
    case 'weekly': {
      const days = s.weekdays && s.weekdays.length ? s.weekdays : [dow(s.start)];
      if (!days.includes(dow(key))) return false;
      return (diffDays(weekStart(s.start), weekStart(key)) / 7) % interval === 0;
    }
    case 'monthly': {
      if (diffMonths(s.start, key) % interval !== 0) return false;
      if (s.monthMode === 'nth') return isNthWeekday(key, s.nth, s.nthWeekday);
      const { y, m, d } = parts(key);
      const dim = daysInMonth(y, m);
      const wanted = s.monthDay === -1 ? dim : Math.min(s.monthDay, dim);
      return d === wanted;
    }
    case 'yearly': {
      const a = parts(s.start);
      const b = parts(key);
      if ((b.y - a.y) % interval !== 0 || a.m !== b.m) return false;
      return b.d === Math.min(a.d, daysInMonth(b.y, b.m));
    }
    default:
      return diffDays(s.start, key) % interval === 0;
  }
}

/** Why an entity (task or related item) is switched off for a period, if it is. */
export function suspension(state, entity, key, scope = 'day') {
  if (state.skips && state.skips[`${entity.id}|${key}`]) return 'skip';
  for (const p of entity.pauses || []) {
    if (key >= periodKey(scope, p.from) && (!p.until || key <= p.until)) return 'pause';
  }
  return null;
}

/** The pause that is switching the entity off on the given date, if any. */
export function activePause(entity, date, scope = 'day') {
  const key = periodKey(scope, date);
  return (entity.pauses || []).find((p) => key >= periodKey(scope, p.from) && (!p.until || key <= p.until)) || null;
}

function keysInRange(scope, from, to) {
  const out = [];
  if (scope === 'week') {
    for (let k = weekStart(from); k <= to; k = addDays(k, 7)) out.push(k);
  } else if (scope === 'month') {
    for (let k = monthStart(from); k <= to; k = addMonths(k, 1)) out.push(k);
  } else {
    for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  }
  return out;
}

function compareOcc(a, b) {
  if (a.key !== b.key) return a.key < b.key ? -1 : 1;
  const ta = a.time || '';
  const tb = b.time || '';
  if (!!ta !== !!tb) return ta ? -1 : 1;
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.sortTitle.localeCompare(b.sortTitle, 'pt');
}

/**
 * Every occurrence whose period overlaps [from, to].
 * opts.presetIds   limit to these presets (default: the active ones)
 * opts.includeOff  keep deactivated occurrences, flagged with `off`
 */
export function getOccurrences(state, from, to, opts = {}) {
  const presetIds = new Set(opts.presetIds || state.presets.filter((p) => p.active).map((p) => p.id));
  const tasks = state.tasks.filter((t) => presetIds.has(t.presetId));
  const byId = new Map(state.tasks.map((t) => [t.id, t]));
  const children = new Map();
  for (const t of tasks) {
    if (!t.parentId) continue;
    if (!children.has(t.parentId)) children.set(t.parentId, []);
    children.get(t.parentId).push(t);
  }

  // Related items can be shifted by a few days, so look slightly beyond the range.
  const xFrom = addDays(from, -8);
  const xTo = addDays(to, 8);
  const index = new Map();
  const all = [];

  for (const task of tasks) {
    const s = task.schedule;
    if (!s || s.kind === 'none' || s.kind === 'inherit') continue;
    const scope = s.scope || 'day';
    const parent = task.parentId ? byId.get(task.parentId) || null : null;
    if (task.parentId && !parent) continue;
    for (const key of keysInRange(scope, xFrom, xTo)) {
      if (!occursAt(s, key)) continue;
      let off = suspension(state, task, key, scope);
      if (!off && parent && suspension(state, parent, key, scope) === 'pause') off = 'parent';
      const occ = {
        type: 'task', id: task.id, task, parent, key, scope,
        time: scope === 'day' ? s.time || null : null,
        duration: s.duration || 30,
        title: task.title, sortTitle: parent ? `${parent.title} ${task.title}` : task.title, off, doneKey: `${task.id}|${key}`,
        subs: [], related: [],
      };
      for (const sub of children.get(task.id) || []) {
        if (!sub.schedule || sub.schedule.kind !== 'inherit') continue;
        const subOff = off ? 'parent' : suspension(state, sub, key, scope);
        occ.subs.push({ task: sub, off: subOff, doneKey: `${sub.id}|${key}` });
      }
      occ.subs.sort((a, b) => (a.task.order || 0) - (b.task.order || 0));
      index.set(`${task.id}|${key}`, occ);
      all.push(occ);
    }
  }

  // Related items: attach to the target task when it happens, otherwise stand alone.
  for (const source of [...all]) {
    for (const rel of source.task.related || []) {
      const date = addDays(source.key, source.scope === 'day' ? Number(rel.offsetDays) || 0 : 0);
      const off = source.off ? 'parent' : suspension(state, rel, date, 'day');
      let target = rel.targetId ? byId.get(rel.targetId) : null;
      if (target && target.schedule && target.schedule.kind === 'inherit') target = byId.get(target.parentId);
      const host = target && target.schedule && target.schedule.scope
        ? index.get(`${target.id}|${periodKey(target.schedule.scope, date)}`)
        : null;
      const item = { rel, source: source.task, off, date, doneKey: `${rel.id}|${date}` };
      if (host && !(host.off && !off)) {
        host.related.push(item);
      } else {
        all.push({
          type: 'related', id: rel.id, task: source.task, rel, parent: null,
          key: periodKey(source.scope, date), scope: source.scope, time: null, duration: 30,
          title: rel.text, sortTitle: rel.text, off, doneKey: item.doneKey, subs: [], related: [],
        });
      }
    }
  }

  return all
    .filter((o) => o.key <= to && periodEnd(o.scope, o.key) >= from)
    .filter((o) => opts.includeOff || !o.off)
    .map((o) => (opts.includeOff ? o : {
      ...o,
      subs: o.subs.filter((x) => !x.off),
      related: o.related.filter((x) => !x.off),
    }))
    .sort(compareOcc);
}

/** Occurrences for a single period, split by how they are integrated. */
export function getPeriod(state, scope, date, opts = {}) {
  const key = periodKey(scope, date);
  const end = periodEnd(scope, key);
  const occ = getOccurrences(state, key, end, opts);
  return {
    key, end,
    day: occ.filter((o) => o.scope === 'day'),
    week: occ.filter((o) => o.scope === 'week'),
    month: occ.filter((o) => o.scope === 'month'),
  };
}

/** The next n period keys on which the task happens, starting at `from`. */
export function nextOccurrences(state, task, from, n = 5) {
  let s = task.schedule;
  if (s && s.kind === 'inherit') {
    const parent = state.tasks.find((t) => t.id === task.parentId);
    s = parent ? parent.schedule : null;
  }
  if (!s || !s.scope) return [];
  const out = [];
  const scope = s.scope;
  let key = periodKey(scope, from);
  const limit = scope === 'day' ? 1500 : scope === 'week' ? 520 : 240;
  for (let i = 0; i < limit && out.length < n; i++) {
    if (occursAt(s, key) && !suspension(state, task, key, scope)) out.push(key);
    key = scope === 'month' ? addMonths(key, 1) : addDays(key, scope === 'week' ? 7 : 1);
    if (s.kind === 'once' && key > periodKey(scope, s.date)) break;
    if (s.end && key > s.end) break;
  }
  return out;
}

/** Is this an every-single-day routine? Used to group routines when printing. */
export function isDailyRoutine(task) {
  const s = task.schedule;
  return !!s && s.kind === 'recurring' && s.scope === 'day' && s.freq === 'daily' && (s.interval || 1) === 1;
}

/** Everyday routines plus weekly ones on four or more days: grouped in a table when printing. */
export function isRoutine(task) {
  if (isDailyRoutine(task)) return true;
  const s = task.schedule;
  return !!s && s.kind === 'recurring' && s.scope === 'day' && s.freq === 'weekly' && (s.interval || 1) === 1 && (s.weekdays || []).length >= 4;
}

// ---- Portuguese descriptions ----------------------------------------------

const MASCULINE = new Set([0, 6]);

function ordinal(nth, weekday) {
  const masc = MASCULINE.has(weekday);
  if (nth === -1) return masc ? 'último' : 'última';
  return `${nth}.${masc ? 'º' : 'ª'}`;
}

function every(interval, one, many) {
  return interval === 1 ? one : many.replace('#', interval);
}

export function describeSchedule(schedule) {
  const s = schedule;
  if (!s || s.kind === 'none') return 'Sem agendamento';
  if (s.kind === 'inherit') return 'Com a tarefa principal';
  const scope = s.scope || 'day';
  const at = s.time ? ` às ${s.time}` : '';
  if (s.kind === 'once') {
    if (scope === 'week') return `Uma vez, na semana de ${fmtShort(weekStart(s.date))}`;
    if (scope === 'month') return `Uma vez, em ${MONTHS[parts(s.date).m - 1]} de ${parts(s.date).y}`;
    return `Uma vez, em ${fmtShort(s.date)}${at}`;
  }
  const n = s.interval || 1;
  let text;
  if (scope === 'week') {
    text = every(n, 'Todas as semanas', 'A cada # semanas') + ' (lista da semana)';
  } else if (scope === 'month') {
    const named = { 1: 'Todos os meses', 3: 'Trimestral', 6: 'Semestral', 12: 'Anual' }[n];
    text = (named || `A cada ${n} meses`) + ' (lista do mês)';
  } else if (s.freq === 'weekly') {
    const days = WEEK_ORDER.filter((d) => (s.weekdays || []).includes(d));
    const list = days.length === 7 ? 'todos os dias' : days.map((d) => WEEKDAYS_SHORT[d]).join(', ');
    text = `${every(n, 'Semanal', 'A cada # semanas')}: ${list}`;
  } else if (s.freq === 'monthly') {
    const base = every(n, 'Mensal', 'A cada # meses');
    if (s.monthMode === 'nth') text = `${base}: ${ordinal(s.nth, s.nthWeekday)} ${WEEKDAYS[s.nthWeekday]}`;
    else text = `${base}: ${s.monthDay === -1 ? 'último dia' : `dia ${s.monthDay}`}`;
  } else if (s.freq === 'yearly') {
    const p = parts(s.start);
    text = `${every(n, 'Anual', 'A cada # anos')}: ${p.d} de ${MONTHS[p.m - 1]}`;
  } else {
    text = every(n, 'Todos os dias', 'A cada # dias');
  }
  text += at;
  if (s.end) text += ` (até ${fmtShort(s.end)})`;
  return text;
}

export function describePause(p) {
  return p.until ? `Desativada de ${fmtShort(p.from)} a ${fmtShort(p.until)}` : `Desativada desde ${fmtShort(p.from)}, até reativar`;
}
