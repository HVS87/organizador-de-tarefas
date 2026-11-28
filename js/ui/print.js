// Printing: A4 sheets for a day, week or month, task sheets and preset dossiers.

import {
  addDays, cap, dow, eachDay, fmtDayMonth, fmtPeriod, fmtShort, monthEnd, monthStart, parts, periodEnd, periodKey,
  today, weekNumber, weekStart, WEEKDAYS, WEEKDAYS_SHORT, WEEK_ORDER,
} from '../dates.js';
import { describeSchedule, getOccurrences } from '../engine.js';
import { buildChecklist, periodItems as getItems, toItem } from '../checklist.js';
import { ctx, SCOPE_LABEL } from './ctx.js';
import { esc, icon, nl2br, openDialog, safeUrl } from './util.js';

let job = null;

const defaults = () => ({
  kind: 'period', scope: 'day', date: today(), layout: 'list', orientation: 'portrait', color: 'color',
  presetIds: ctx.store.state.presets.filter((p) => p.active).map((p) => p.id),
  subs: true, wider: true, routines: true, materials: false, legend: true, notes: false, log: true,
});

// ---- building blocks -------------------------------------------------------

function pItem(i, o, compact = false) {
  const kids = o.subs ? i.children.filter((c) => !c.off) : [];
  return `<div class="pi${compact ? ' compact' : ''}" style="--c:${i.color}">
    <div class="pl"><span class="pbox"></span><span class="psym">${esc(i.shape)}</span>${i.time ? `<span class="ptime">${i.time}</span>` : ''}<span class="ptitle">${esc(i.title)}${i.note ? ` <em>(${esc(i.note)})</em>` : ''}</span></div>
    ${o.materials && i.materials.length && !compact ? `<div class="pmat">Levar/usar: ${esc(i.materials.join(', '))}</div>` : ''}
    ${kids.length ? `<div class="pkids">${kids.map((c) => `<div class="pk"><span class="pbox"></span><span>${esc(c.title)}${c.note ? ` <em>(${esc(c.note)})</em>` : ''}</span></div>`).join('')}</div>` : ''}
  </div>`;
}

function legend(list, o) {
  if (!o.legend) return '';
  const cats = new Map();
  for (const i of list) if (i.category) cats.set(i.category.id, i.category);
  if (!cats.size) return '';
  return `<div class="plegend">${[...cats.values()].map((c) => `<span style="--c:${c.color}"><i class="pswatch"></i><b class="psym">${esc(c.shape)}</b>${esc(c.name)}</span>`).join('')}</div>`;
}

function head(title, o, sub = '') {
  const presets = ctx.store.state.presets.filter((p) => o.presetIds.includes(p.id)).map((p) => p.name).join(' · ');
  return `<header class="phead"><h1>${esc(title)}</h1><p>${esc(sub || presets)}</p></header>`;
}

function notesBlock(o, lines = 4) {
  return o.notes ? `<div class="pnotes"><h2>Notas</h2>${'<div class="pline"></div>'.repeat(lines)}</div>` : '';
}

function periodItems(o) {
  let { key, end, list } = getItems(ctx.store.state, o.scope, o.date, { presetIds: o.presetIds });
  if (!o.wider) list = list.filter((i) => i.scope === o.scope || i.scope === 'day');
  return { key, end, list };
}

/**
 * Related tasks normally print under the task they are attached to. Where that
 * task is not printed with its checklist (it sits in the routines table, or
 * subtasks are left out), they are listed on the day in their own right.
 */
function withLiftedRelated(dayItems, lift) {
  const out = [];
  for (const i of dayItems) {
    const mine = lift(i) ? i.children.filter((c) => c.kind === 'rel' && !c.off) : [];
    out.push(mine.length ? { ...i, children: i.children.filter((c) => !mine.includes(c)) } : i);
    for (const c of mine) out.push({ ...i, id: c.id, title: c.title, note: c.note, time: null, children: [], materials: [], daily: false });
  }
  return out;
}

/** Routines table: one row per everyday task, one tick box per day. */
function tracker(routines, days, title) {
  if (!routines.length) return '';
  const rows = new Map();
  for (const i of routines) {
    if (!rows.has(i.id)) rows.set(i.id, { i, days: new Set() });
    rows.get(i.id).days.add(i.key);
  }
  const many = days.length > 7;
  return `<section class="ptracker${many ? ' many' : ''}"><h2>${title}</h2><table><thead><tr><th></th>${days.map((d) => `<th>${many ? parts(d).d : WEEKDAYS_SHORT[dow(d)]}</th>`).join('')}</tr></thead><tbody>
    ${[...rows.values()].map((r) => `<tr style="--c:${r.i.color}"><td class="pt-name"><span class="psym">${esc(r.i.shape)}</span>${r.i.time ? `<span class="ptime">${r.i.time}</span>` : ''}${esc(r.i.title)}</td>${days.map((d) => `<td class="${r.days.has(d) ? '' : 'na'}"></td>`).join('')}</tr>`).join('')}
  </tbody></table></section>`;
}

// ---- period sheets ---------------------------------------------------------

function listSheet(o) {
  const cl = buildChecklist(ctx.store.state, o.scope, o.date, { presetIds: o.presetIds });
  let sections = cl.sections;
  if (!o.wider) sections = sections.filter((s) => (o.scope === 'day' ? !['week', 'month'].includes(s.id) : o.scope === 'week' ? s.id !== 'month' : true));
  const all = sections.flatMap((s) => s.items);
  return `${head(cl.title, o)}
    <div class="pcols">${sections.length ? sections.map((s) => `<section class="psec"><h2>${esc(s.title)}</h2>${s.items.map((i) => pItem(i, o)).join('')}</section>`).join('') : '<p class="pempty">Sem tarefas neste período.</p>'}</div>
    ${notesBlock(o)}${legend(all, o)}`;
}

function weekSheet(o) {
  const { key, end, list } = periodItems(o);
  const days = eachDay(key, end);
  const dayItems = withLiftedRelated(list.filter((i) => i.scope === 'day'), (i) => !o.subs || (o.routines && i.daily));
  const routines = o.routines ? dayItems.filter((i) => i.daily) : [];
  const rest = o.routines ? dayItems.filter((i) => !i.daily) : dayItems;
  const week = list.filter((i) => i.scope === 'week');
  const month = list.filter((i) => i.scope === 'month');
  return `${head(fmtPeriod('week', key), o)}
    ${tracker(routines, days, 'Rotinas diárias')}
    <div class="pweek">${days.map((d) => `<section class="pday"><h2>${cap(WEEKDAYS[dow(d)])} <small>${fmtDayMonth(d)}</small></h2>${rest.filter((i) => i.key === d).map((i) => pItem(i, o, true)).join('') || '<p class="pempty">—</p>'}</section>`).join('')}</div>
    <div class="pextra">
      ${week.length ? `<section class="psec"><h2>Durante a semana</h2><div class="pcols tight">${week.map((i) => pItem(i, o, true)).join('')}</div></section>` : ''}
      ${month.length ? `<section class="psec"><h2>Tarefas do mês</h2><div class="pcols tight">${month.map((i) => pItem(i, o, true)).join('')}</div></section>` : ''}
    </div>
    ${notesBlock(o, 3)}${legend(list, o)}`;
}

function monthSheet(o) {
  const { state } = ctx.store;
  const ms = monthStart(o.date);
  const me = monthEnd(o.date);
  const first = weekStart(ms);
  const last = addDays(weekStart(me), 6);
  let list = getOccurrences(state, ms, me, { presetIds: o.presetIds }).map((x) => toItem(state, x));
  if (!o.wider) list = list.filter((i) => i.scope !== 'week');
  const dayItems = withLiftedRelated(list.filter((i) => i.scope === 'day' && i.key >= ms && i.key <= me), () => true);
  const routines = o.routines ? dayItems.filter((i) => i.daily) : [];
  const rest = o.routines ? dayItems.filter((i) => !i.daily) : dayItems;
  const month = list.filter((i) => i.scope === 'month');
  const weekKeys = [...new Set(list.filter((i) => i.scope === 'week').map((i) => i.key))].sort();
  const weekly = new Map();
  for (const i of list.filter((x) => x.scope === 'week')) {
    if (!weekly.has(i.id)) weekly.set(i.id, { i, keys: new Set() });
    weekly.get(i.id).keys.add(i.key);
  }
  let rows = '';
  for (let w = first; w <= last; w = addDays(w, 7)) {
    rows += `<tr><th class="pwk">S${weekNumber(w)}</th>${eachDay(w, addDays(w, 6)).map((d) => (d < ms || d > me
      ? '<td class="other"></td>'
      : `<td><b class="pnum">${parts(d).d}</b>${rest.filter((i) => i.key === d).map((i) => `<div class="pm" style="--c:${i.color}"><span class="pbox"></span><span class="psym">${esc(i.shape)}</span>${i.time ? `<span class="ptime">${i.time}</span>` : ''}${esc(i.title)}</div>`).join('')}</td>`)).join('')}</tr>`;
  }
  return `${head(fmtPeriod('month', ms), o)}
    <table class="pmonth"><thead><tr><th class="pwk"></th>${WEEK_ORDER.map((d) => `<th>${cap(WEEKDAYS[d])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    ${tracker(routines, eachDay(ms, me), 'Rotinas diárias')}
    <div class="pextra">
      ${month.length ? `<section class="psec"><h2>Durante o mês</h2><div class="pcols tight">${month.map((i) => pItem(i, o, true)).join('')}</div></section>` : ''}
      ${weekly.size ? `<section class="ptracker"><h2>Todas as semanas</h2><table><thead><tr><th></th>${weekKeys.map((k) => `<th>S${weekNumber(k)}</th>`).join('')}</tr></thead><tbody>
        ${[...weekly.values()].map((r) => `<tr style="--c:${r.i.color}"><td class="pt-name"><span class="psym">${esc(r.i.shape)}</span>${esc(r.i.title)}</td>${weekKeys.map((k) => `<td class="${r.keys.has(k) ? '' : 'na'}"></td>`).join('')}</tr>`).join('')}
      </tbody></table></section>` : ''}
    </div>
    ${notesBlock(o, 3)}${legend(list, o)}`;
}

// ---- task sheet and dossier ------------------------------------------------

function taskSheet(taskId, o) {
  const { store } = ctx;
  const t = store.task(taskId);
  if (!t) return '';
  const cat = store.category(t.categoryId);
  const preset = store.preset(t.presetId);
  const parent = t.parentId ? store.task(t.parentId) : null;
  const kids = store.childrenOf(t.id);
  const color = (cat && cat.color) || (preset && preset.color) || '#616161';
  const url = (l) => {
    const u = safeUrl(l.url);
    return `<li><b>${esc(l.label || 'Link')}</b>${u ? `<br><span class="purl">${esc(u)}</span>` : ''}</li>`;
  };
  return `<article class="ptask" style="--c:${color}">
    <header class="phead task"><p>${esc([preset ? preset.name : '', parent ? parent.title : ''].filter(Boolean).join(' › '))}</p><h1><span class="psym">${esc(cat ? cat.shape : '●')}</span>${esc(t.title)}</h1></header>
    <table class="pmeta"><tbody>
      <tr><th>Categoria</th><td>${esc(cat ? cat.name : '—')}</td><th>Periodicidade</th><td>${esc(describeSchedule(t.schedule))}</td></tr>
    </tbody></table>
    ${t.description ? `<section><h2>Descrição e instruções</h2><p>${nl2br(t.description)}</p></section>` : ''}
    ${t.materials.length ? `<section><h2>Materiais necessários</h2><div class="pcols tight">${t.materials.map((m) => `<div class="pk"><span class="pbox"></span><span>${esc(m)}</span></div>`).join('')}</div></section>` : ''}
    ${kids.length ? `<section><h2>Subtarefas</h2>${kids.map((k) => `<div class="pstep"><span class="pbox"></span><div><b>${esc(k.title)}</b> <small>${esc(describeSchedule(k.schedule))}</small>${k.description ? `<p>${nl2br(k.description)}</p>` : ''}${k.materials.length ? `<p class="pmat">Materiais: ${esc(k.materials.join(', '))}</p>` : ''}</div></div>`).join('')}</section>` : ''}
    ${t.related.length ? `<section><h2>Tarefas conexas</h2>${t.related.map((r) => {
    const target = r.targetId ? store.task(r.targetId) : null;
    return `<div class="pstep"><span class="pbox"></span><div><b>${esc(r.text)}</b>${target ? ` <small>junto com «${esc(target.title)}»</small>` : ''}</div></div>`;
  }).join('')}</section>` : ''}
    ${t.videos.length ? `<section><h2>Vídeos instrucionais</h2><ul class="plinks">${t.videos.map(url).join('')}</ul></section>` : ''}
    ${t.links.length ? `<section><h2>Links</h2><ul class="plinks">${t.links.map(url).join('')}</ul></section>` : ''}
    ${t.attachments.length ? `<section><h2>Documentos anexos</h2><ul class="plinks">${t.attachments.map((a) => `<li>${esc(a.name)}</li>`).join('')}</ul></section>` : ''}
    ${t.notes ? `<section><h2>Notas</h2><p>${nl2br(t.notes)}</p></section>` : ''}
    ${o.log ? `<section class="plog"><h2>Registo de execução</h2><table><thead><tr><th>Data</th><th>Feito por</th><th>Observações</th></tr></thead><tbody>${'<tr><td></td><td></td><td></td></tr>'.repeat(6)}</tbody></table></section>` : ''}
  </article>`;
}

function dossier(presetId, o) {
  const { store } = ctx;
  const p = store.preset(presetId);
  if (!p) return '';
  const tops = store.state.tasks.filter((t) => t.presetId === presetId && !t.parentId).sort((a, b) => a.order - b.order);
  return `<article class="pcover"><header class="phead"><p>Dossier de tarefas</p><h1>${esc(p.name)}</h1></header>
      ${p.description ? `<p>${esc(p.description)}</p>` : ''}
      <h2>Índice</h2><ol>${tops.map((t) => `<li>${esc(t.title)} <small>${esc(describeSchedule(t.schedule))}</small></li>`).join('')}</ol>
      <p class="pfoot">Emitido em ${fmtShort(today())}</p></article>
    ${tops.map((t) => taskSheet(t.id, o)).join('')}`;
}

export function buildPaper(o) {
  let inner;
  if (o.kind === 'task') inner = taskSheet(o.taskId, o);
  else if (o.kind === 'dossier') inner = dossier(o.presetId, o);
  else if (o.layout === 'grid' && o.scope === 'week') inner = weekSheet(o);
  else if (o.layout === 'grid' && o.scope === 'month') inner = monthSheet(o);
  else inner = listSheet(o);
  const layout = o.kind === 'period' ? (o.layout === 'grid' && o.scope !== 'day' ? `grid-${o.scope}` : `list-${o.scope}`) : o.kind;
  return `<div class="paper ${o.orientation} ${o.color} ${layout}" data-orientation="${o.orientation}" data-color="${o.color}">${inner}</div>`;
}

// ---- dialog ----------------------------------------------------------------

const check = (name, label, o) => `<label class="tick"><input type="checkbox" name="${name}" data-change="print-opt"${o[name] ? ' checked' : ''}><span>${label}</span></label>`;
const seg = (name, options, o) => `<div class="segmented" role="radiogroup">${options.map(([v, l]) => `<label class="${o[name] === v ? 'on' : ''}"><input type="radio" name="${name}" value="${v}" data-change="print-opt"${o[name] === v ? ' checked' : ''}>${l}</label>`).join('')}</div>`;

function renderDialog() {
  const o = job;
  const period = o.kind === 'period';
  const grid = period && o.layout === 'grid' && o.scope !== 'day';
  const title = period ? 'Imprimir lista de tarefas' : o.kind === 'task' ? 'Imprimir ficha da tarefa' : 'Imprimir dossier do preset';
  return `
    <div class="dialog-head"><h2>${title}</h2><button class="icon-btn" data-action="close-dialog" aria-label="Fechar">${icon('close')}</button></div>
    <div class="dialog-body print-body">
      <form class="print-options" id="print-form" onsubmit="return false">
        ${period ? `
        <div class="field"><span>Período</span>${seg('scope', [['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês']], o)}</div>
        <label class="field"><span>Data</span><input type="date" name="date" value="${o.date}" data-change="print-opt"></label>
        <div class="field"><span>Formato</span>${seg('layout', [['list', 'Checklist'], ['grid', 'Calendário']], o)}
          ${o.scope === 'day' && o.layout === 'grid' ? '<small class="hint">O dia é sempre impresso em checklist.</small>' : ''}</div>` : ''}
        <div class="field"><span>Orientação (A4)</span>${seg('orientation', [['portrait', 'Vertical'], ['landscape', 'Horizontal']], o)}</div>
        <div class="field"><span>Impressora</span>${seg('color', [['color', 'A cores'], ['bw', 'Preto e branco']], o)}
          <small class="hint">${o.color === 'bw' ? 'As categorias são distinguidas por símbolos.' : 'As categorias são distinguidas por cores.'}</small></div>
        ${period ? `
        <fieldset class="group"><legend>Presets a incluir</legend>
          ${ctx.store.state.presets.map((p) => `<label class="tick"><input type="checkbox" name="preset" value="${p.id}" data-change="print-opt"${o.presetIds.includes(p.id) ? ' checked' : ''}><i class="swatch" style="--c:${p.color}"></i><span>${esc(p.name)}${p.active ? '' : ' <em>(desativado)</em>'}</span></label>`).join('')}
        </fieldset>
        <fieldset class="group"><legend>Opções</legend>
          ${check('subs', 'Incluir subtarefas e tarefas conexas', o)}
          ${check('wider', o.scope === 'day' ? 'Incluir tarefas da semana e do mês' : o.scope === 'week' ? 'Incluir tarefas do mês' : 'Incluir tarefas semanais', o)}
          ${grid ? check('routines', 'Agrupar rotinas diárias numa tabela', o) : ''}
          ${grid ? '' : check('materials', 'Mostrar materiais necessários', o)}
          ${check('legend', 'Legenda de categorias', o)}
          ${check('notes', 'Linhas para notas', o)}
        </fieldset>` : `
        <fieldset class="group"><legend>Opções</legend>${check('log', 'Incluir registo de execução', o)}</fieldset>`}
      </form>
      <div class="print-preview" id="print-preview"><div class="preview-zoom">${buildPaper(o)}</div></div>
    </div>
    <div class="dialog-foot">
      <span class="muted">Pré-visualização em A4 ${o.orientation === 'portrait' ? 'vertical' : 'horizontal'}</span><div class="spacer"></div>
      <button class="btn text" data-action="close-dialog">Cancelar</button>
      <button class="btn primary" data-action="do-print">${icon('print')}Imprimir</button>
    </div>`;
}

let dlg = null;

function fitPreview() {
  if (!dlg) return;
  const wrap = dlg.el.querySelector('#print-preview');
  const paper = wrap && wrap.querySelector('.paper');
  if (!paper) return;
  const zoomEl = wrap.querySelector('.preview-zoom');
  zoomEl.style.zoom = 1;
  const z = Math.min(1, (wrap.clientWidth - 32) / paper.offsetWidth);
  zoomEl.style.zoom = z;
}

export function openPrint(opts = {}) {
  job = { ...defaults(), ...opts };
  if (job.kind === 'period' && job.scope !== 'day' && !opts.layout) job.layout = 'grid';
  if (job.kind === 'period' && job.layout === 'grid' && job.scope !== 'day' && opts.subs == null) job.subs = false;
  if (job.kind === 'period' && job.layout === 'grid' && job.scope !== 'day' && !opts.orientation) job.orientation = 'landscape';
  dlg = openDialog({ cls: 'dialog-print', label: 'Imprimir', render: renderDialog, onClose: () => { dlg = null; } });
  fitPreview();
  return dlg;
}

export function updatePrintOption(input) {
  if (!job || !dlg) return;
  const form = dlg.el.querySelector('#print-form');
  if (input.name === 'preset') {
    job.presetIds = [...form.querySelectorAll('input[name=preset]:checked')].map((i) => i.value);
  } else if (input.type === 'checkbox') {
    job[input.name] = input.checked;
  } else if (input.name === 'date') {
    if (input.value) job.date = input.value;
  } else {
    job[input.name] = input.value;
    if (input.name === 'layout' || input.name === 'scope') {
      job.orientation = job.layout === 'grid' && job.scope !== 'day' ? 'landscape' : 'portrait';
    }
  }
  dlg.refresh();
  fitPreview();
}

function fillPrintRoot(o) {
  document.getElementById('print-root').innerHTML = buildPaper(o);
  let style = document.getElementById('page-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'page-style';
    document.head.appendChild(style);
  }
  style.textContent = `@page { size: A4 ${o.orientation}; margin: 10mm; }`;
}

/** Fills the print container for the current view when printing from the browser menu. */
export function preparePlainPrint(scope, date) {
  if (document.body.classList.contains('printing')) return;
  const o = { ...defaults(), scope, date };
  if (scope !== 'day') { o.layout = 'grid'; o.orientation = 'landscape'; o.subs = false; }
  fillPrintRoot(o);
}

export function currentJob() {
  return job;
}

/** Sends the current job to the printer through a print-only container. */
export function doPrint() {
  if (!job) return;
  fillPrintRoot(job);
  document.body.classList.add('printing');
  const done = () => {
    document.body.classList.remove('printing');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

export { SCOPE_LABEL };
