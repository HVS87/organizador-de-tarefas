// Main views: calendar (day, week, month), checklist, task manager, presets, settings.

import {
  addDays, addMonths, cap, dow, eachDay, fmtDayMonth, fmtLong, fmtMonth, fmtPeriod, fmtShort, fmtWeek, monthEnd, monthStart,
  parts, periodKey, timeToMinutes, today, weekNumber, weekStart, WEEKDAYS_SHORT, WEEK_ORDER, MONTHS, WEEKDAYS_LETTER,
} from '../dates.js';
import { activePause, describePause, describeSchedule, getOccurrences } from '../engine.js';
import { buildChecklist, countItems, toItem, weekMonth } from '../checklist.js';
import { PALETTE, SHAPES } from '../store.js';
import { TEMPLATES } from '../templates.js';
import { ctx, SCOPE_LABEL, VIEW_SCOPE } from './ctx.js';
import { esc, icon } from './util.js';

const HOUR = 48;

function items(from, to) {
  const { state } = ctx.store;
  return getOccurrences(state, from, to, { includeOff: ctx.ui.showOff }).map((o) => toItem(state, o));
}

function itemAttrs(i) {
  return `data-task="${i.taskId}" data-key="${i.key}" data-scope="${i.scope}"`;
}

function chip(i) {
  const cls = `chip${i.done ? ' done' : ''}${i.off ? ' off' : ''}${i.time ? ' timed' : ''}`;
  return `<button class="${cls}" style="--c:${i.color}" data-action="open-item" ${itemAttrs(i)} title="${esc(i.title)}">`
    + `${i.time ? `<span class="chip-time">${i.time}</span>` : ''}<span class="chip-title">${esc(i.title)}</span></button>`;
}

function offButton(entityId, key, scope, off, title) {
  if (off === 'parent') return '';
  return off
    ? `<button class="icon-btn small" data-action="reactivate" data-id="${entityId}" data-key="${key}" data-scope="${scope}" title="Reativar" aria-label="Reativar ${esc(title)}">${icon('play')}</button>`
    : `<button class="icon-btn small" data-action="deactivate" data-id="${entityId}" data-key="${key}" data-scope="${scope}" title="Desativar" aria-label="Desativar ${esc(title)}">${icon('pause')}</button>`;
}

function checkbox(doneKey, done, off, title) {
  return `<label class="check"><input type="checkbox" data-change="toggle-done" data-done="${doneKey}" ${done ? 'checked' : ''} ${off ? 'disabled' : ''} aria-label="Concluir: ${esc(title)}"><span class="box">${icon('check')}</span></label>`;
}

export function checkRow(i) {
  const meta = [i.category ? i.category.name : '', i.preset ? i.preset.name : ''].filter(Boolean).join(' · ');
  const kids = i.children.map((c) => `
    <li class="child${c.done ? ' done' : ''}${c.off ? ' off' : ''}${c.kind === 'rel' ? ' rel' : ''}">
      ${checkbox(c.doneKey, c.done, c.off, c.title)}
      <span class="child-title">${c.kind === 'rel' ? icon('connect') : ''}${esc(c.title)}${c.note ? ` <em>(${esc(c.note)})</em>` : ''}</span>
      ${offButton(c.id, c.key, c.scope, c.off, c.title)}
    </li>`).join('');
  return `
  <li class="row${i.done ? ' done' : ''}${i.off ? ' off' : ''}" style="--c:${i.color}" data-row="${i.doneKey}">
    <div class="row-line">
      ${checkbox(i.doneKey, i.done, i.off, i.title)}
      <button class="row-main" data-action="open-item" ${itemAttrs(i)}>
        ${i.time ? `<span class="row-time">${i.time}</span>` : ''}
        <span class="row-title">${i.type === 'related' ? icon('connect') : ''}${esc(i.title)}${i.note ? ` <em>(${esc(i.note)})</em>` : ''}</span>
        <span class="row-meta"><i class="dot"></i>${esc(meta)}${i.off ? ' · <b>desativada</b>' : ''}</span>
      </button>
      ${offButton(i.id, i.key, i.scope, i.off, i.title)}
    </div>
    ${kids ? `<ul class="children">${kids}</ul>` : ''}
  </li>`;
}

// ---- calendar: time grid ---------------------------------------------------

function layoutTimed(list) {
  const evs = list.map((i) => {
    const s = timeToMinutes(i.time);
    return { i, s, e: Math.min(1440, s + Math.max(i.duration, 25)) };
  }).sort((a, b) => a.s - b.s || b.e - a.e);
  const groups = [];
  let cur = [];
  let end = -1;
  for (const ev of evs) {
    if (cur.length && ev.s >= end) { groups.push(cur); cur = []; end = -1; }
    let col = 0;
    while (cur.some((o) => o.col === col && o.e > ev.s)) col++;
    ev.col = col;
    cur.push(ev);
    end = Math.max(end, ev.e);
  }
  if (cur.length) groups.push(cur);
  for (const g of groups) {
    const n = Math.max(...g.map((e) => e.col)) + 1;
    for (const e of g) e.n = n;
  }
  return evs;
}

function dayColumn(date, list) {
  const evs = layoutTimed(list.filter((i) => i.time));
  const now = new Date();
  const nowLine = date === today() ? `<div class="now" style="top:${((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR}px"></div>` : '';
  return `<div class="daycol" data-action="new-at" data-date="${date}">${nowLine}${evs.map((e) => {
    const i = e.i;
    const top = (e.s / 60) * HOUR;
    const height = Math.max(20, ((e.e - e.s) / 60) * HOUR - 2);
    const cls = `event${i.done ? ' done' : ''}${i.off ? ' off' : ''}${height < 34 ? ' short' : ''}`;
    return `<button class="${cls}" style="--c:${i.color};top:${top}px;height:${height}px;left:${(e.col / e.n) * 100}%;width:calc(${100 / e.n}% - 3px)" data-action="open-item" ${itemAttrs(i)} title="${i.time} ${esc(i.title)}">`
      + `<span class="event-title">${esc(i.title)}</span><span class="event-time">${i.time}</span></button>`;
  }).join('')}</div>`;
}

function band(label, list, scope, date) {
  if (!list.length) return '';
  return `<div class="band"><button class="band-label" data-action="go-list" data-scope="${scope}" data-date="${date}" title="Abrir lista">${label}<small>${list.filter((i) => i.done).length}/${list.filter((i) => !i.off).length}</small></button><div class="band-chips">${list.map(chip).join('')}</div></div>`;
}

function timeGrid(days, all) {
  const t = today();
  const hours = Array.from({ length: 24 }, (_, h) => `<div class="hour"><span>${h ? `${String(h).padStart(2, '0')}:00` : ''}</span></div>`).join('');
  const byDay = (d) => all.filter((i) => i.scope === 'day' && i.key === d);
  const single = days.length === 1;
  return `
  <div class="cal cols-${days.length}">
    <div class="cal-head">
      <div class="gutter"></div>
      ${days.map((d) => `<button class="col-head${d === t ? ' today' : ''}" data-action="go-day" data-date="${d}"><span class="dow">${WEEKDAYS_SHORT[dow(d)]}</span><span class="num">${parts(d).d}</span></button>`).join('')}
    </div>
    ${single ? '' : band('Semana', all.filter((i) => i.scope === 'week'), 'week', days[0])}
    ${single ? '' : band('Mês', all.filter((i) => i.scope === 'month'), 'month', days[0])}
    <div class="allday">
      <div class="gutter">Sem hora</div>
      ${days.map((d) => `<div class="allday-cell" data-action="new-at" data-date="${d}" data-untimed="1">${byDay(d).filter((i) => !i.time).map(chip).join('')}</div>`).join('')}
    </div>
    <div class="grid-scroll" id="grid-scroll">
      <div class="timegrid" style="height:${24 * HOUR}px">
        <div class="hours">${hours}</div>
        ${days.map((d) => dayColumn(d, byDay(d))).join('')}
      </div>
    </div>
  </div>`;
}

function sidePanel(title, list, scope, date) {
  const active = list.filter((i) => !i.off);
  return `
  <section class="panel">
    <header><h3>${title}</h3><span class="count">${active.filter((i) => i.done).length}/${active.length}</span>
      <button class="icon-btn small" data-action="go-list" data-scope="${scope}" data-date="${date}" title="Abrir lista">${icon('list')}</button></header>
    ${list.length ? `<ul class="rows compact">${list.map(checkRow).join('')}</ul>` : '<p class="empty-small">Nada previsto.</p>'}
  </section>`;
}

function dayView(date) {
  const ws = weekStart(date);
  const ms = monthStart(date);
  const all = items(date, date);
  return `<div class="dayview">${timeGrid([date], all)}
    <aside class="sidepanel">
      ${sidePanel('Tarefas da semana', all.filter((i) => i.scope === 'week'), 'week', ws)}
      ${sidePanel('Tarefas do mês', all.filter((i) => i.scope === 'month'), 'month', ms)}
    </aside></div>`;
}

function weekView(date) {
  const ws = weekStart(date);
  const all = items(ws, addDays(ws, 6)).filter((i) => i.scope !== 'month' || i.key === weekMonth(ws));
  return timeGrid(eachDay(ws, addDays(ws, 6)), all);
}

function monthView(date) {
  const ms = monthStart(date);
  const me = monthEnd(date);
  const first = weekStart(ms);
  const last = addDays(weekStart(me), 6);
  const all = items(first, last);
  const t = today();
  const MAX = 4;
  let rows = '';
  for (let w = first; w <= last; w = addDays(w, 7)) {
    const wk = all.filter((i) => i.scope === 'week' && i.key === w);
    const wkActive = wk.filter((i) => !i.off);
    rows += `<div class="mrow"><button class="wk" data-action="go-list" data-scope="week" data-date="${w}" title="Tarefas da semana ${weekNumber(w)}"><b>S${weekNumber(w)}</b>${wk.length ? `<small>${wkActive.filter((i) => i.done).length}/${wkActive.length}</small>` : ''}</button>`;
    for (const d of eachDay(w, addDays(w, 6))) {
      const list = all.filter((i) => i.scope === 'day' && i.key === d);
      const p = parts(d);
      rows += `<div class="mcell${d < ms || d > me ? ' other' : ''}${d === t ? ' today' : ''}" data-action="new-at" data-date="${d}" data-untimed="1">
        <button class="mnum" data-action="go-day" data-date="${d}" aria-label="${esc(fmtLong(d))}">${p.d === 1 ? `${p.d} ${MONTHS[p.m - 1].slice(0, 3)}` : p.d}</button>
        ${list.slice(0, MAX).map(chip).join('')}
        ${list.length > MAX ? `<button class="more" data-action="go-day" data-date="${d}">+${list.length - MAX} mais</button>` : ''}
      </div>`;
    }
    rows += '</div>';
  }
  return `
  <div class="month">
    ${band('Mês', all.filter((i) => i.scope === 'month' && i.key === ms), 'month', ms)}
    <div class="mhead"><div class="wk"></div>${WEEK_ORDER.map((d) => `<div>${WEEKDAYS_SHORT[d]}</div>`).join('')}</div>
    <div class="mgrid">${rows}</div>
  </div>`;
}

// ---- checklist view --------------------------------------------------------

function listView(date) {
  const scope = ctx.ui.listScope;
  const cl = buildChecklist(ctx.store.state, scope, date, { includeOff: ctx.ui.showOff });
  const { total, done } = countItems(cl);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return `
  <div class="page listpage">
    <div class="page-head">
      <div class="segmented" role="tablist" aria-label="Período da lista">
        ${['day', 'week', 'month'].map((s) => `<button role="tab" aria-selected="${s === scope}" class="${s === scope ? 'on' : ''}" data-action="list-scope" data-scope="${s}">${SCOPE_LABEL[s]}</button>`).join('')}
      </div>
      <div class="progress" title="${done} de ${total} concluídas"><div class="bar"><i style="width:${pct}%"></i></div><span id="progress-text">${done}/${total}</span></div>
      <div class="spacer"></div>
      <button class="btn tonal" data-action="export-list" data-format="md">${icon('download')}Markdown</button>
      <button class="btn tonal" data-action="export-list" data-format="txt">${icon('download')}Texto</button>
      <button class="btn tonal" data-action="export-list" data-format="csv">${icon('download')}CSV</button>
      <button class="btn tonal" data-action="export-list" data-format="copy">${icon('copy')}Copiar</button>
      <button class="btn primary" data-action="open-print">${icon('print')}Imprimir</button>
    </div>
    ${cl.sections.length ? cl.sections.map((s) => `
      <section class="lsec" data-section="${s.id}">
        <h3>${esc(s.title)}<span class="count">${s.items.filter((i) => i.done && !i.off).length}/${s.items.filter((i) => !i.off).length}</span></h3>
        <ul class="rows">${s.items.map(checkRow).join('')}</ul>
      </section>`).join('') : `
      <div class="empty">${icon('tasks')}<h3>Sem tarefas neste período</h3>
        <p>Crie uma tarefa ou ative um preset para começar.</p>
        <div><button class="btn primary" data-action="new-task">${icon('plus')}Criar tarefa</button>
        <button class="btn tonal" data-action="nav" data-view="presets">Ver presets e templates</button></div></div>`}
  </div>`;
}

// ---- all tasks -------------------------------------------------------------

export function statusOf(entity, scope = 'day') {
  const p = activePause(entity, today(), scope);
  if (p) return { off: true, text: describePause(p) };
  const next = (entity.pauses || []).filter((x) => x.from > today()).sort((a, b) => (a.from < b.from ? -1 : 1))[0];
  return { off: false, text: next ? `Ativa · pausa a partir de ${fmtShort(next.from)}` : 'Ativa' };
}

function taskRow(t, child) {
  const { store } = ctx;
  const cat = store.category(t.categoryId);
  const scope = (t.schedule && t.schedule.scope) || 'day';
  const st = statusOf(t, scope);
  return `
  <tr class="${child ? 'sub' : ''}${st.off ? ' off' : ''}" data-task-row="${t.id}">
    <td class="t-title"><button class="linklike" data-action="open-task" data-task="${t.id}"><i class="dot" style="--c:${cat ? cat.color : '#9aa0a6'}"></i>${esc(t.title)}</button></td>
    <td>${cat ? esc(cat.name) : '—'}</td>
    <td>${esc(describeSchedule(t.schedule))}</td>
    <td><span class="status${st.off ? ' off' : ''}">${esc(st.text)}</span></td>
    <td class="t-actions">
      ${st.off
    ? `<button class="icon-btn small" data-action="reactivate" data-id="${t.id}" data-key="${periodKey(scope, today())}" data-scope="${scope}" title="Reativar" aria-label="Reativar ${esc(t.title)}">${icon('play')}</button>`
    : `<button class="icon-btn small" data-action="deactivate" data-id="${t.id}" data-scope="${scope}" title="Desativar" aria-label="Desativar ${esc(t.title)}">${icon('pause')}</button>`}
      <button class="icon-btn small" data-action="edit-task" data-task="${t.id}" title="Editar" aria-label="Editar ${esc(t.title)}">${icon('edit')}</button>
    </td>
  </tr>`;
}

function tasksView() {
  const { store } = ctx;
  const q = ctx.ui.query.trim().toLowerCase();
  const match = (t) => !q || [t.title, t.description, t.notes, ...(t.materials || [])].join(' ').toLowerCase().includes(q);
  let body = '';
  let shown = 0;
  for (const p of store.state.presets) {
    const tops = store.state.tasks.filter((t) => t.presetId === p.id && !t.parentId).sort((a, b) => a.order - b.order);
    let rows = '';
    for (const t of tops) {
      const kids = store.childrenOf(t.id);
      const kidHits = kids.filter(match);
      if (!match(t) && !kidHits.length) continue;
      rows += taskRow(t, false);
      shown++;
      for (const k of (q ? kidHits : kids)) { rows += taskRow(k, true); shown++; }
    }
    if (!rows && q) continue;
    body += `
    <section class="tgroup">
      <header><i class="swatch" style="--c:${p.color}"></i><h3>${esc(p.name)}</h3>${p.active ? '' : '<span class="status off">Preset desativado</span>'}
        <div class="spacer"></div><button class="btn text" data-action="new-task" data-preset="${p.id}">${icon('plus')}Nova tarefa</button></header>
      ${rows ? `<div class="table-wrap"><table class="ttable"><thead><tr><th>Tarefa</th><th>Categoria</th><th>Periodicidade</th><th>Estado</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty-small">Este preset ainda não tem tarefas.</p>'}
    </section>`;
  }
  return `<div class="page">
    <div class="page-head"><h2>Todas as tarefas</h2><span class="count" id="tasks-count">${shown} ${q ? 'resultado(s)' : 'tarefa(s)'}</span><div class="spacer"></div>
      <button class="btn primary" data-action="new-task">${icon('plus')}Nova tarefa</button></div>
    ${body || `<div class="empty">${icon('search')}<h3>Nenhuma tarefa encontrada</h3><p>Experimente outro termo de pesquisa.</p></div>`}
  </div>`;
}

// ---- presets ---------------------------------------------------------------

function presetsView() {
  const { store } = ctx;
  const cards = store.state.presets.map((p) => {
    const n = store.state.tasks.filter((t) => t.presetId === p.id).length;
    return `
    <article class="card${p.active ? '' : ' inactive'}" data-preset-card="${p.id}">
      <header><i class="swatch" style="--c:${p.color}"></i><h3>${esc(p.name)}</h3>
        <label class="switch" title="${p.active ? 'Desativar preset' : 'Ativar preset'}"><input type="checkbox" data-change="toggle-preset" data-preset="${p.id}" ${p.active ? 'checked' : ''} aria-label="Preset ativo: ${esc(p.name)}"><span></span></label></header>
      <p>${esc(p.description || 'Sem descrição.')}</p>
      <p class="muted">${n} tarefa(s) e subtarefa(s) · ${p.active ? 'Ativo' : 'Desativado'}</p>
      <footer>
        <button class="btn text" data-action="edit-preset" data-preset="${p.id}">${icon('edit')}Editar</button>
        <button class="btn text" data-action="export-preset" data-preset="${p.id}">${icon('download')}Exportar</button>
        <button class="btn text" data-action="print-dossier" data-preset="${p.id}">${icon('print')}Dossier</button>
        <button class="btn text danger-text" data-action="delete-preset" data-preset="${p.id}">${icon('trash')}Eliminar</button>
      </footer>
    </article>`;
  }).join('');
  const templates = TEMPLATES.map((t) => `
    <article class="card template" data-template-card="${t.id}">
      <header><span class="tpl-icon" style="--c:${t.data.preset.color}">${icon(t.icon)}</span><h3>${esc(t.data.preset.name)}</h3></header>
      <p>${esc(t.data.preset.description)}</p>
      <p class="muted">${t.data.tasks.filter((x) => !x.parentId).length} tarefas · ${t.data.tasks.filter((x) => x.parentId).length} subtarefas</p>
      <footer><button class="btn tonal" data-action="install-template" data-template="${t.id}">${icon('plus')}Adicionar aos meus presets</button></footer>
    </article>`).join('');
  return `<div class="page">
    <div class="page-head"><h2>Os meus presets</h2><div class="spacer"></div>
      <button class="btn tonal" data-action="import-preset">${icon('upload')}Importar preset</button>
      <button class="btn primary" data-action="new-preset">${icon('plus')}Novo preset</button></div>
    <p class="lead">Um preset é um conjunto de tarefas que pode ativar ou desativar de uma só vez. Pode ter vários ativos em simultâneo.</p>
    <div class="cards" id="preset-cards">${cards}</div>
    <div class="page-head"><h2>Templates prontos a usar</h2></div>
    <p class="lead">Adicione um template e adapte-o à sua casa: todas as tarefas podem ser editadas, desativadas ou eliminadas.</p>
    <div class="cards" id="template-cards">${templates}</div>
  </div>`;
}

// ---- settings --------------------------------------------------------------

function settingsView() {
  const { store } = ctx;
  const cats = store.state.categories.map((c) => `
    <tr data-cat-row="${c.id}">
      <td><input type="color" value="${c.color}" data-change="cat-field" data-cat="${c.id}" data-field="color" aria-label="Cor de ${esc(c.name)}"></td>
      <td><select data-change="cat-field" data-cat="${c.id}" data-field="shape" aria-label="Símbolo de ${esc(c.name)}">${SHAPES.map((s) => `<option${s === c.shape ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
      <td class="grow"><input type="text" value="${esc(c.name)}" data-change="cat-field" data-cat="${c.id}" data-field="name" aria-label="Nome da categoria"></td>
      <td class="muted">${store.state.tasks.filter((t) => t.categoryId === c.id).length} tarefa(s)</td>
      <td><button class="icon-btn small" data-action="delete-category" data-cat="${c.id}" title="Eliminar categoria" aria-label="Eliminar categoria ${esc(c.name)}">${icon('trash')}</button></td>
    </tr>`).join('');
  return `<div class="page narrow">
    <div class="page-head"><h2>Categorias</h2></div>
    <p class="lead">As categorias dão cor às tarefas no calendário e nas folhas impressas. Na impressão a preto e branco, cada categoria é identificada pelo seu símbolo.</p>
    <div class="table-wrap"><table class="ttable cats"><thead><tr><th>Cor</th><th>Símbolo</th><th>Nome</th><th></th><th></th></tr></thead><tbody>${cats}</tbody></table></div>
    <form class="inline-form" data-submit="add-category">
      <input type="text" name="name" placeholder="Nova categoria" aria-label="Nome da nova categoria" required>
      <button class="btn tonal" type="submit">${icon('plus')}Adicionar categoria</button>
    </form>
    <div class="page-head"><h2>Cópia de segurança</h2></div>
    <p class="lead">Os dados ficam guardados apenas neste navegador. Exporte uma cópia para os guardar ou passar para outro dispositivo.</p>
    <div class="btn-row">
      <button class="btn tonal" data-action="export-backup">${icon('download')}Exportar tudo</button>
      <button class="btn tonal" data-action="import-backup">${icon('upload')}Importar cópia</button>
      <button class="btn text danger-text" data-action="reset-all">${icon('trash')}Apagar todos os dados</button>
    </div>
  </div>`;
}

// ---- shell pieces ----------------------------------------------------------

export function periodTitle() {
  const { view, date, listScope } = ctx.ui;
  if (view === 'dia') return cap(fmtLong(date));
  if (view === 'semana') return cap(fmtWeek(date));
  if (view === 'mes') return cap(fmtMonth(date));
  if (view === 'lista') return fmtPeriod(listScope, periodKey(listScope, date));
  return { tarefas: 'Tarefas', presets: 'Presets', definicoes: 'Definições' }[view] || '';
}

export function currentScope() {
  const { view, listScope } = ctx.ui;
  return view === 'lista' ? listScope : VIEW_SCOPE[view] || null;
}

export function renderMain() {
  const { view, date } = ctx.ui;
  switch (view) {
    case 'dia': return dayView(date);
    case 'semana': return weekView(date);
    case 'mes': return monthView(date);
    case 'lista': return listView(date);
    case 'tarefas': return tasksView();
    case 'presets': return presetsView();
    case 'definicoes': return settingsView();
    default: return weekView(date);
  }
}

export function renderMiniCal(month) {
  const ms = monthStart(month);
  const first = weekStart(ms);
  const t = today();
  const sel = ctx.ui.date;
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(first, i);
    const cls = `${d.slice(0, 7) !== ms.slice(0, 7) ? 'other ' : ''}${d === t ? 'today ' : ''}${d === sel ? 'sel' : ''}`;
    cells += `<button class="${cls}" data-action="pick-date" data-date="${d}" aria-label="${esc(fmtLong(d))}">${parts(d).d}</button>`;
  }
  return `
    <div class="mini-head"><span>${cap(fmtMonth(ms))}</span>
      <button class="icon-btn small" data-action="mini-nav" data-date="${addMonths(ms, -1)}" aria-label="Mês anterior">${icon('left')}</button>
      <button class="icon-btn small" data-action="mini-nav" data-date="${addMonths(ms, 1)}" aria-label="Mês seguinte">${icon('right')}</button></div>
    <div class="mini-grid">${WEEK_ORDER.map((d) => `<span>${WEEKDAYS_LETTER[d]}</span>`).join('')}${cells}</div>`;
}

export function renderPresetList() {
  return ctx.store.state.presets.map((p) => `
    <label class="preset-toggle" style="--c:${p.color}">
      <input type="checkbox" data-change="toggle-preset" data-preset="${p.id}" ${p.active ? 'checked' : ''}>
      <span class="box">${icon('check')}</span><span class="name">${esc(p.name)}</span>
    </label>`).join('');
}

export { fmtDayMonth, PALETTE };
