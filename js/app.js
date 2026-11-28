// Application shell: routing, rendering and event handling.

import { addDays, addMonths, isDate, minutesToTime, periodKey, today } from './dates.js';
import { createStore } from './store.js';
import { files } from './files.js';
import { buildChecklist, toCSV, toMarkdown, toText } from './checklist.js';
import { TEMPLATES } from './templates.js';
import { ctx, SCOPE_VIEW } from './ui/ctx.js';
import {
  closeAllDialogs, confirmDialog, dialogs, download, pickFile, slug, toast, topDialog,
} from './ui/util.js';
import { currentScope, periodTitle, renderMain, renderMiniCal, renderPresetList } from './ui/views.js';
import {
  addAttachments, addEditorRow, deleteTaskFlow, openDeactivate, openEditor, openPresetDialog, openSheet,
  removeAttachment, submitDeactivate, submitEditor, syncConditions,
} from './ui/sheet.js';
import { doPrint, openPrint, preparePlainPrint, updatePrintOption } from './ui/print.js';

const UI_KEY = 'organizador.interface.v1';
const VIEWS = ['dia', 'semana', 'mes', 'lista', 'tarefas', 'presets', 'definicoes'];
const CALENDAR = ['dia', 'semana', 'mes', 'lista'];

const store = createStore(localStorage, files);
ctx.store = store;
ctx.files = files;
const ui = ctx.ui;

try {
  Object.assign(ui, JSON.parse(localStorage.getItem(UI_KEY) || '{}'));
} catch { /* keep defaults */ }
ui.query = '';
ui.date = today();
ui.miniMonth = ui.date;
if (window.matchMedia('(max-width: 900px)').matches) ui.sidebar = false;

function saveUi() {
  localStorage.setItem(UI_KEY, JSON.stringify({ listScope: ui.listScope, showOff: ui.showOff, sidebar: ui.sidebar, view: ui.view }));
}

// ---- routing ---------------------------------------------------------------

function readHash() {
  const [, view, date] = location.hash.split('/');
  if (VIEWS.includes(view)) ui.view = view;
  if (isDate(date)) { ui.date = date; ui.miniMonth = date; }
}

let shownHash = '';

function go(view = ui.view, date = ui.date) {
  ui.view = view;
  ui.date = date;
  ui.miniMonth = date;
  shownHash = `#/${view}/${date}`;
  if (location.hash !== shownHash) location.hash = shownHash;
  saveUi();
  render();
}
ctx.go = go;

// ---- rendering -------------------------------------------------------------

const $ = (sel) => document.querySelector(sel);
let firstGrid = true;

function render() {
  const main = $('#main');
  const scroller = $('#grid-scroll');
  const gridTop = scroller ? scroller.scrollTop : null;
  const pageTop = main.scrollTop;
  const active = document.activeElement;
  const focusKey = active && active.dataset ? active.dataset.done : null;

  document.body.classList.toggle('sidebar-closed', !ui.sidebar);
  $('#period-title').textContent = periodTitle();
  const cal = CALENDAR.includes(ui.view);
  for (const el of document.querySelectorAll('[data-cal-only]')) el.hidden = !cal;
  for (const b of document.querySelectorAll('#view-switch button')) {
    const on = b.dataset.view === ui.view;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
  }
  for (const b of document.querySelectorAll('#side-nav button')) {
    const on = b.dataset.view === ui.view || (b.dataset.view === 'semana' && ['dia', 'semana', 'mes'].includes(ui.view));
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  $('#mini-cal').innerHTML = renderMiniCal(ui.miniMonth);
  $('#preset-list').innerHTML = renderPresetList();
  $('#show-off').checked = ui.showOff;
  main.innerHTML = renderMain();
  main.dataset.view = ui.view;

  const sc = $('#grid-scroll');
  if (sc) {
    if (gridTop != null && !firstGrid) sc.scrollTop = gridTop;
    else { sc.scrollTop = 6.5 * 48; firstGrid = false; }
  }
  main.scrollTop = pageTop;
  if (focusKey && !topDialog()) {
    const again = main.querySelector(`[data-done="${CSS.escape(focusKey)}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  document.title = `${periodTitle()} · Organizador de Tarefas`;
}
ctx.render = render;

store.subscribe(() => {
  render();
  for (const d of dialogs()) if (d.el.classList.contains('dialog-sheet')) d.refresh();
});

window.addEventListener('hashchange', () => {
  if (location.hash === shownHash) return;
  shownHash = location.hash;
  readHash();
  saveUi();
  render();
});

// ---- helpers ---------------------------------------------------------------

function shift(dir) {
  const scope = currentScope() || 'day';
  if (scope === 'month') return addMonths(ui.date.slice(0, 8) + '01', dir);
  return addDays(ui.date, dir * (scope === 'week' ? 7 : 1));
}

function closeSheets() {
  for (const d of [...dialogs()]) if (d.el.classList.contains('dialog-sheet')) d.close();
}

async function readJsonFile() {
  const file = await pickFile('.json,application/json');
  if (!file) return null;
  try {
    return JSON.parse(await file.text());
  } catch {
    toast('O ficheiro não é JSON válido.', 'error');
    return null;
  }
}

function dataUrlToBlob(dataUrl) {
  const [meta, b64] = dataUrl.split(',');
  const type = (meta.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

// ---- actions ---------------------------------------------------------------

const actions = {
  'toggle-sidebar': () => { ui.sidebar = !ui.sidebar; saveUi(); render(); },
  today: () => go(ui.view, today()),
  prev: () => go(ui.view, shift(-1)),
  next: () => go(ui.view, shift(1)),
  'set-view': (el) => go(el.dataset.view),
  nav: (el) => {
    if (window.matchMedia('(max-width: 900px)').matches) ui.sidebar = false;
    go(el.dataset.view);
  },
  'pick-date': (el) => go(CALENDAR.includes(ui.view) ? ui.view : 'dia', el.dataset.date),
  'mini-nav': (el) => { ui.miniMonth = el.dataset.date; $('#mini-cal').innerHTML = renderMiniCal(ui.miniMonth); },
  'go-day': (el) => go('dia', el.dataset.date),
  'go-list': (el) => { ui.listScope = el.dataset.scope; saveUi(); go('lista', el.dataset.date); },
  'list-scope': (el) => { ui.listScope = el.dataset.scope; saveUi(); render(); },

  'new-task': (el) => openEditor({ presetId: el.dataset.preset || undefined }),
  'new-at': (el, e) => {
    if (e.target !== el) return;
    let time = '';
    if (!el.dataset.untimed) {
      const y = e.clientY - el.getBoundingClientRect().top;
      time = minutesToTime(Math.max(0, Math.min(1410, Math.floor(y / 24) * 30)));
    }
    openEditor({ date: el.dataset.date, time });
  },
  'open-item': (el) => openSheet(el.dataset.task, { key: el.dataset.key, scope: el.dataset.scope }),
  'open-task': (el) => {
    closeSheets();
    openSheet(el.dataset.task, el.dataset.key ? { key: el.dataset.key } : null);
  },
  'edit-task': (el) => openEditor({ taskId: el.dataset.task }),
  'new-subtask': (el) => openEditor({ parentId: el.dataset.task }),
  'delete-task': async (el) => { if (await deleteTaskFlow(el.dataset.task)) { closeSheets(); toast('Tarefa eliminada.'); } },
  'close-dialog': () => { const d = topDialog(); if (d) d.close(); },

  deactivate: (el) => openDeactivate(el.dataset.id, el.dataset.key || null, el.dataset.scope || 'day'),
  reactivate: (el) => { store.reactivate(el.dataset.id, el.dataset.key, el.dataset.scope || 'day'); toast('Reativada.'); },
  'remove-pause': (el) => store.removePause(el.dataset.id, el.dataset.pause),

  'open-file': async (el) => {
    const f = await files.get(el.dataset.file);
    if (!f) { toast('O documento já não está disponível neste navegador.', 'error'); return; }
    download(f.name, dataUrlToBlob(f.dataUrl));
  },
  'add-row': (el) => addEditorRow(el.dataset.kind, el.closest('form')),
  'remove-row': (el) => el.closest('[data-row]').remove(),
  'remove-attachment': (el) => removeAttachment(el.dataset.file),

  'export-list': async (el) => {
    const scope = ui.listScope;
    const cl = buildChecklist(store.state, scope, ui.date);
    const name = `tarefas-${SCOPE_VIEW[scope]}-${periodKey(scope, ui.date)}`;
    const fmt = el.dataset.format;
    if (fmt === 'md') download(`${name}.md`, toMarkdown(cl), 'text/markdown;charset=utf-8');
    else if (fmt === 'csv') download(`${name}.csv`, toCSV(cl), 'text/csv;charset=utf-8');
    else if (fmt === 'txt') download(`${name}.txt`, toText(cl));
    else {
      try {
        await navigator.clipboard.writeText(toText(cl));
        toast('Lista copiada.');
      } catch {
        toast('Não foi possível copiar. Use a exportação em texto.', 'error');
      }
      return;
    }
    toast('Lista exportada.');
  },
  'open-print': () => openPrint({ scope: currentScope() || 'day', date: ui.date }),
  'do-print': () => doPrint(),
  'print-task': (el) => openPrint({ kind: 'task', taskId: el.dataset.task }),
  'print-dossier': (el) => openPrint({ kind: 'dossier', presetId: el.dataset.preset }),

  'new-preset': () => openPresetDialog(null),
  'edit-preset': (el) => openPresetDialog(el.dataset.preset),
  'delete-preset': async (el) => {
    const p = store.preset(el.dataset.preset);
    const n = store.state.tasks.filter((t) => t.presetId === p.id).length;
    const ok = await confirmDialog({
      title: 'Eliminar preset',
      text: `Eliminar «${p.name}» e as suas ${n} tarefa(s)? Esta ação não pode ser anulada. Se só quer deixar de o ver, desative-o.`,
      ok: 'Eliminar', danger: true,
    });
    if (ok) { store.deletePreset(p.id); toast('Preset eliminado.'); }
  },
  'export-preset': async (el) => {
    const data = await store.exportPreset(el.dataset.preset);
    download(`preset-${slug(data.preset.name)}.json`, JSON.stringify(data, null, 2), 'application/json');
    toast('Preset exportado.');
  },
  'import-preset': async () => {
    const data = await readJsonFile();
    if (!data) return;
    try {
      const p = await store.importPreset(data);
      toast(`Preset «${p.name}» importado.`);
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'install-template': async (el) => {
    const tpl = TEMPLATES.find((t) => t.id === el.dataset.template);
    const p = await store.importPreset(tpl.data);
    toast(`«${p.name}» adicionado aos seus presets.`);
  },

  'delete-category': async (el) => {
    const c = store.category(el.dataset.cat);
    const ok = await confirmDialog({ title: 'Eliminar categoria', text: `Eliminar a categoria «${c.name}»? As tarefas ficam sem categoria.`, ok: 'Eliminar', danger: true });
    if (ok) store.deleteCategory(c.id);
  },
  'export-backup': async () => {
    download(`organizador-copia-${today()}.json`, JSON.stringify(await store.exportBackup(), null, 2), 'application/json');
    toast('Cópia de segurança exportada.');
  },
  'import-backup': async () => {
    const data = await readJsonFile();
    if (!data) return;
    const ok = await confirmDialog({ title: 'Importar cópia de segurança', text: 'Os dados atuais serão substituídos pelos da cópia. Continuar?', ok: 'Substituir', danger: true });
    if (!ok) return;
    try {
      await store.importBackup(data);
      toast('Cópia de segurança importada.');
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'reset-all': async () => {
    const ok = await confirmDialog({ title: 'Apagar todos os dados', text: 'Todas as tarefas, presets e documentos serão eliminados deste navegador. Esta ação não pode ser anulada.', ok: 'Apagar tudo', danger: true });
    if (ok) { await store.reset(); toast('Dados apagados.'); }
  },
};

const changes = {
  'toggle-done': (el) => store.toggleDone(el.dataset.done, el.checked),
  'toggle-preset': (el) => store.setPresetActive(el.dataset.preset, el.checked),
  'show-off': (el) => { ui.showOff = el.checked; saveUi(); render(); },
  'cat-field': (el) => {
    const c = store.category(el.dataset.cat);
    try {
      store.saveCategory({ ...c, [el.dataset.field]: el.value });
    } catch (e) {
      toast(e.message, 'error');
      render();
    }
  },
  'print-opt': (el) => updatePrintOption(el),
  'add-attachment': (el) => addAttachments(el),
};

const submits = {
  'save-task': (form) => { if (submitEditor(form)) topDialog().close(); },
  deactivate: (form) => {
    try {
      submitDeactivate(form);
      topDialog().close();
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'save-preset': (form) => {
    try {
      store.savePreset({ id: form.dataset.preset || undefined, name: form.elements.name.value, description: form.elements.description.value, color: form.elements.color.value });
      topDialog().close();
      toast('Preset guardado.');
    } catch (e) {
      toast(e.message, 'error');
    }
  },
  'add-category': (form) => {
    try {
      store.saveCategory({ name: form.elements.name.value });
    } catch (e) {
      toast(e.message, 'error');
    }
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el && changes[el.dataset.change]) changes[el.dataset.change](el, e);
  const form = e.target.closest('form');
  if (form && form.querySelector('[data-if]')) syncConditions(form);
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-submit]');
  if (!form) return;
  e.preventDefault();
  submits[form.dataset.submit](form);
});

let searchTimer = null;
$('#search').addEventListener('input', (e) => {
  ui.query = e.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (ui.view !== 'tarefas') go('tarefas');
    else $('#main').innerHTML = renderMain();
  }, 120);
});

document.addEventListener('keydown', (e) => {
  if (topDialog() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(input|textarea|select)$/i.test(e.target.tagName)) return;
  const map = { d: 'dia', s: 'semana', m: 'mes', l: 'lista' };
  if (map[e.key]) go(map[e.key]);
  else if (e.key === 't') go(ui.view, today());
  else if (e.key === 'c') { e.preventDefault(); openEditor(); } else if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
});

window.addEventListener('beforeprint', () => preparePlainPrint(currentScope() || 'day', ui.date));

// Keep the "now" line and today's highlight current.
setInterval(() => { if (!topDialog() && CALENDAR.includes(ui.view)) render(); }, 5 * 60 * 1000);

readHash();
if (!location.hash) history.replaceState(null, '', `#/${ui.view}/${ui.date}`);
render();

// Exposed for automated tests and debugging.
window.organizador = { store, ui, go, closeAllDialogs };
