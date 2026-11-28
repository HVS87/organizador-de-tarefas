// Date helpers. Dates travel through the app as 'YYYY-MM-DD' strings and all
// arithmetic is done in UTC so daylight-saving changes never shift a day.

export const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const WEEKDAYS_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
// Monday-first order of weekday indexes (0 = Sunday).
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');

export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = toDate(s);
  return !Number.isNaN(d.getTime()) && fmt(d) === s;
}

export function toDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fmt(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function ymd(y, m, d) {
  return fmt(new Date(Date.UTC(y, m - 1, d)));
}

export function today() {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
}

export function parts(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

export function addDays(s, n) {
  return fmt(new Date(toDate(s).getTime() + n * DAY_MS));
}

export function diffDays(a, b) {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY_MS);
}

/** Day of week, 0 = Sunday. */
export function dow(s) {
  return toDate(s).getUTCDay();
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Monday of the week containing s. */
export function weekStart(s) {
  return addDays(s, -((dow(s) + 6) % 7));
}

export function weekEnd(s) {
  return addDays(weekStart(s), 6);
}

export function monthStart(s) {
  return s.slice(0, 8) + '01';
}

export function monthEnd(s) {
  const { y, m } = parts(s);
  return ymd(y, m, daysInMonth(y, m));
}

/** Adds n months, clamping the day to the length of the target month. */
export function addMonths(s, n) {
  const { y, m, d } = parts(s);
  const idx = y * 12 + (m - 1) + n;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return ymd(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function diffMonths(a, b) {
  const pa = parts(a);
  const pb = parts(b);
  return (pb.y - pa.y) * 12 + (pb.m - pa.m);
}

export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** ISO-8601 week number. */
export function weekNumber(s) {
  const d = toDate(s);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const fDay = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fDay + 3);
  return 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
}

/** Start of the period (day, week or month) that contains the date. */
export function periodKey(scope, s) {
  if (scope === 'week') return weekStart(s);
  if (scope === 'month') return monthStart(s);
  return s;
}

export function periodEnd(scope, key) {
  if (scope === 'week') return addDays(key, 6);
  if (scope === 'month') return monthEnd(key);
  return key;
}

// ---- Portuguese formatting -------------------------------------------------

export function fmtShort(s) {
  const { y, m, d } = parts(s);
  return `${pad(d)}/${pad(m)}/${y}`;
}

export function fmtLong(s) {
  const { y, m, d } = parts(s);
  return `${WEEKDAYS[dow(s)]}, ${d} de ${MONTHS[m - 1]} de ${y}`;
}

export function fmtDayMonth(s) {
  const { m, d } = parts(s);
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

export function fmtMonth(s) {
  const { y, m } = parts(s);
  return `${MONTHS[m - 1]} de ${y}`;
}

export function fmtWeek(s) {
  const a = weekStart(s);
  const b = addDays(a, 6);
  const pa = parts(a);
  const pb = parts(b);
  if (pa.m === pb.m) return `${pa.d} – ${pb.d} de ${MONTHS[pa.m - 1]} de ${pa.y}`;
  if (pa.y === pb.y) return `${pa.d} ${MONTHS_SHORT[pa.m - 1]} – ${pb.d} ${MONTHS_SHORT[pb.m - 1]} de ${pa.y}`;
  return `${pa.d} ${MONTHS_SHORT[pa.m - 1]} ${pa.y} – ${pb.d} ${MONTHS_SHORT[pb.m - 1]} ${pb.y}`;
}

export function fmtPeriod(scope, key) {
  if (scope === 'week') return `Semana ${weekNumber(key)} · ${fmtWeek(key)}`;
  if (scope === 'month') return cap(fmtMonth(key));
  return cap(fmtLong(key));
}

export function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function timeToMinutes(t) {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
