// Task sheet ("ficha"), task editor, and the deactivate / preset dialogs.

import {
  addDays, cap, dow, fmtLong, fmtMonth, fmtPeriod, fmtShort, fmtWeek, parts, periodKey, today, WEEKDAYS, WEEK_ORDER,
} from '../dates.js';
import { activePause, describePause, describeSchedule, nextOccurrences, suspension } from '../engine.js';
import { PALETTE, uid } from '../store.js';
import { readAsDataUrl } from '../files.js';
import { ctx } from './ctx.js';
import {
  confirmDialog, esc, fileSize, icon, nl2br, openDialog, safeUrl, toast, videoEmbed,
} from './util.js';

const OFFSETS = [[-2, '2 dias antes'], [-1, 'no dia anterior'], [0, 'no mesmo dia'], [1, 'no dia seguinte'], [2, '2 dias depois']];
const offsetLabel = (n) => (OFFSETS.find((o) => o[0] === n) || [n, n < 0 ? `${-n} dias antes` : `${n} dias depois`])[1];

// ---- task sheet ------------------------------------------------------------

function offState(entity, key, scope) {
  const { state } = ctx.store;
  if (key) return suspension(state, entity, key, scope);
  return activePause(entity, today(), scope) ? 'pause' : null;
}

function toggleButton(entity, key, scope, off, big) {
  const cls = big ? 'btn tonal' : 'icon-btn small';
  const k = key || '';
  if (off) {
    return `<button class="${cls}" data-action="reactivate" data-id="${entity.id}" data-key="${k || periodKey(scope, today())}" data-scope="${scope}" title="Reativar" aria-label="Reativar">${icon('play')}${big ? 'Reativar' : ''}</button>`;
  }
  return `<button class="${cls}" data-action="deactivate" data-id="${entity.id}" data-key="${k}" data-scope="${scope}" title="Desativar" aria-label="Desativar">${icon('pause')}${big ? 'Desativar…' : ''}</button>`;
}

function section(title, ic, body, extra = '') {
  return `<section class="fsec"><h3>${icon(ic)}${title}${extra}</h3>${body}</section>`;
}

function renderSheet(taskId, occ) {
  const { store } = ctx;
  const { state } = store;
  const t = store.task(taskId);
  if (!t) return '<div class="dialog-body"><p>Esta tarefa já não existe.</p></div><div class="dialog-foot"><button class="btn text" data-action="close-dialog">Fechar</button></div>';
  const parent = t.parentId ? store.task(t.parentId) : null;
  const cat = store.category(t.categoryId);
  const preset = store.preset(t.presetId);
  const kids = store.childrenOf(t.id);
  const inherit = t.schedule.kind === 'inherit';
  const sched = inherit && parent ? parent.schedule : t.schedule;
  const scope = (sched && sched.scope) || 'day';
  const key = occ && occ.key ? occ.key : null;
  const off = offState(t, key, scope);
  const color = (cat && cat.color) || (preset && preset.color) || '#616161';
  const doneKey = key ? `${t.id}|${key}` : null;

  let body = '';

  if (key) {
    body += `<div class="occ-bar${off ? ' off' : ''}">
      <div><small>Ocorrência</small><b>${esc(fmtPeriod(scope, key))}${sched.time ? ` · ${sched.time}` : ''}</b>${off ? `<em>${off === 'skip' ? 'Desativada nesta ocorrência' : 'Desativada neste período'}</em>` : ''}</div>
      ${off ? '' : `<label class="check big"><input type="checkbox" data-change="toggle-done" data-done="${doneKey}" ${state.done[doneKey] ? 'checked' : ''}><span class="box">${icon('check')}</span><span>Concluída</span></label>`}
      ${toggleButton(t, key, scope, off, true)}
    </div>`;
  } else {
    body += `<div class="occ-bar${off ? ' off' : ''}"><div><small>Estado</small><b>${off ? esc(describePause(activePause(t, today(), scope))) : 'Ativa'}</b></div>${toggleButton(t, null, scope, off, true)}</div>`;
  }

  if (t.description) body += section('Descrição e instruções', 'note', `<p class="text">${nl2br(t.description)}</p>`);

  if (t.materials.length) {
    body += section('Materiais necessários', 'box', `<ul class="materials">${t.materials.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`);
  }

  if (!parent) {
    const rows = kids.map((k) => {
      const kInherit = k.schedule.kind === 'inherit';
      const kScope = kInherit ? scope : (k.schedule.scope || 'day');
      const kKey = kInherit ? key : null;
      const kOff = off && kInherit ? 'parent' : offState(k, kKey, kScope);
      const dk = kKey ? `${k.id}|${kKey}` : null;
      return `<li class="subrow${kOff ? ' off' : ''}" data-sub="${k.id}">
        ${dk && !kOff ? `<label class="check"><input type="checkbox" data-change="toggle-done" data-done="${dk}" ${state.done[dk] ? 'checked' : ''} aria-label="Concluir: ${esc(k.title)}"><span class="box">${icon('check')}</span></label>` : '<span class="bullet"></span>'}
        <button class="linklike grow" data-action="open-task" data-task="${k.id}" data-key="${kKey || ''}">${esc(k.title)}<small>${esc(describeSchedule(k.schedule))}${kOff ? ' · desativada' : ''}</small></button>
        ${kOff === 'parent' ? '' : toggleButton(k, kKey, kScope, kOff, false)}
        <button class="icon-btn small" data-action="edit-task" data-task="${k.id}" title="Editar subtarefa" aria-label="Editar ${esc(k.title)}">${icon('edit')}</button>
      </li>`;
    }).join('');
    body += section('Subtarefas', 'tasks', `${rows ? `<ul class="subrows">${rows}</ul>` : '<p class="muted">Sem subtarefas.</p>'}
      <button class="btn text" data-action="new-subtask" data-task="${t.id}">${icon('plus')}Adicionar subtarefa</button>`);
  }

  if (t.related.length) {
    const rows = t.related.map((r) => {
      const target = r.targetId ? store.task(r.targetId) : null;
      const rKey = key && scope === 'day' ? addDays(key, r.offsetDays) : null;
      const rOff = off ? 'parent' : offState(r, rKey, 'day');
      return `<li class="subrow${rOff ? ' off' : ''}" data-rel="${r.id}">
        <span class="bullet"></span>
        <span class="grow">${esc(r.text)}<small>${target ? `Junto com «${esc(target.title)}»` : 'Tarefa independente'}, ${offsetLabel(r.offsetDays)}${rOff ? ' · desativada' : ''}</small></span>
        ${rOff === 'parent' ? '' : toggleButton(r, rKey, 'day', rOff, false)}
      </li>`;
    }).join('');
    body += section('Tarefas conexas', 'connect', `<p class="muted">Aparecem automaticamente sempre que esta tarefa acontece.</p><ul class="subrows">${rows}</ul>`);
  }

  const incoming = state.tasks.filter((x) => x.related.some((r) => r.targetId === t.id));
  if (incoming.length) {
    body += section('Recebe tarefas conexas de', 'connect', `<ul class="plain">${incoming.map((x) => x.related.filter((r) => r.targetId === t.id).map((r) => `<li><button class="linklike" data-action="open-task" data-task="${x.id}">${esc(x.title)}</button>: ${esc(r.text)}</li>`).join('')).join('')}</ul>`);
  }

  if (t.videos.length) {
    body += section('Vídeos instrucionais', 'video', t.videos.map((v) => {
      const url = safeUrl(v.url);
      const embed = videoEmbed(v.url);
      const label = esc(v.label || v.url);
      if (embed) return `<figure class="video"><iframe src="${esc(embed)}" title="${label}" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><figcaption><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a></figcaption></figure>`;
      if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) return `<figure class="video"><video controls preload="none" src="${esc(url)}"></video><figcaption>${label}</figcaption></figure>`;
      return url ? `<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icon('video')} ${label}</a></p>` : `<p>${label}</p>`;
    }).join(''));
  }

  if (t.links.length) {
    body += section('Links', 'link', `<ul class="plain">${t.links.map((l) => {
      const url = safeUrl(l.url);
      return `<li>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(l.label || l.url)}</a>` : esc(l.label || l.url)}</li>`;
    }).join('')}</ul>`);
  }

  if (t.attachments.length) {
    body += section('Documentos anexos', 'file', `<ul class="files">${t.attachments.map((a) => `<li><button class="file" data-action="open-file" data-file="${a.id}">${icon('file')}<span>${esc(a.name)}</span><small>${fileSize(a.size)}</small></button></li>`).join('')}</ul>`);
  }

  if (t.notes) body += section('Notas', 'note', `<p class="text">${nl2br(t.notes)}</p>`);

  if (t.pauses.length) {
    body += section('Desativações', 'pause', `<ul class="subrows">${t.pauses.map((p) => `<li class="subrow"><span class="bullet"></span><span class="grow">${esc(describePause(p))}</span><button class="icon-btn small" data-action="remove-pause" data-id="${t.id}" data-pause="${p.id}" title="Remover desativação" aria-label="Remover desativação">${icon('trash')}</button></li>`).join('')}</ul>`);
  }

  const next = nextOccurrences(state, t, today(), 5);
  if (next.length) {
    body += section('Próximas ocorrências', 'calendar', `<p class="next">${next.map((k) => `<span>${esc(scope === 'day' ? fmtShort(k) : scope === 'week' ? `semana de ${fmtShort(k)}` : fmtMonth(k))}</span>`).join('')}</p>`);
  }

  return `
    <div class="dialog-head sheet-head" style="--c:${color}">
      <div class="grow">
        ${parent ? `<button class="crumb" data-action="open-task" data-task="${parent.id}" data-key="${inherit && key ? key : ''}">${icon('left')}${esc(parent.title)}</button>` : ''}
        <h2 id="sheet-title">${esc(t.title)}</h2>
        <div class="tags">
          ${cat ? `<span class="tag"><i class="dot" style="--c:${cat.color}"></i>${esc(cat.name)}</span>` : ''}
          ${preset ? `<span class="tag">${icon('layers')}${esc(preset.name)}</span>` : ''}
          <span class="tag">${icon(t.schedule.kind === 'recurring' ? 'repeat' : 'clock')}${esc(describeSchedule(t.schedule))}</span>
        </div>
      </div>
      <button class="icon-btn" data-action="close-dialog" aria-label="Fechar">${icon('close')}</button>
    </div>
    <div class="dialog-body sheet-body">${body}</div>
    <div class="dialog-foot">
      <button class="btn text danger-text" data-action="delete-task" data-task="${t.id}">${icon('trash')}Eliminar</button>
      <div class="spacer"></div>
      <button class="btn tonal" data-action="print-task" data-task="${t.id}">${icon('print')}Imprimir ficha</button>
      <button class="btn primary" data-action="edit-task" data-task="${t.id}">${icon('edit')}Editar</button>
    </div>`;
}

export function openSheet(taskId, occ = null) {
  return openDialog({ cls: 'dialog-sheet', label: 'Ficha da tarefa', render: () => renderSheet(taskId, occ) });
}

// ---- deactivate dialog -----------------------------------------------------

export function openDeactivate(entityId, key, scope = 'day') {
  const { store } = ctx;
  const e = store.entity(entityId);
  if (!e) return null;
  const name = e.title || e.text;
  const from = key || periodKey(scope, today());
  const onceLabel = scope === 'week' ? `Só na semana de ${fmtWeek(from)}` : scope === 'month' ? `Só em ${fmtMonth(from)}` : `Só em ${fmtLong(from)}`;
  const dlg = openDialog({
    cls: 'dialog-small',
    label: 'Desativar',
    render: () => `
      <form data-submit="deactivate" data-id="${entityId}" data-key="${key || ''}" novalidate>
        <div class="dialog-head"><h2>Desativar</h2></div>
        <div class="dialog-body">
          <p class="lead">«${esc(name)}» deixa de aparecer nas listas e no calendário, sem ser eliminada.</p>
          ${key ? `<label class="radio"><input type="radio" name="mode" value="once" checked><span>${esc(onceLabel)}</span></label>` : ''}
          <label class="radio"><input type="radio" name="mode" value="range"${key ? '' : ' checked'}><span>Durante um período, até uma data</span></label>
          <label class="radio"><input type="radio" name="mode" value="open"><span>Até ser reativada manualmente</span></label>
          <div class="field-row" data-if="mode:range,open">
            <label class="field"><span>A partir de</span><input type="date" name="from" value="${from}" required></label>
            <label class="field" data-if="mode:range"><span>Até (inclusive)</span><input type="date" name="until" value="${addDays(from, 6)}"></label>
          </div>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn text" data-action="close-dialog">Cancelar</button>
          <button type="submit" class="btn primary">Desativar</button>
        </div>
      </form>`,
  });
  syncConditions(dlg.el);
  return dlg;
}

export function submitDeactivate(form) {
  const { store } = ctx;
  const id = form.dataset.id;
  const mode = form.elements.mode.value;
  if (mode === 'once') store.setSkip(id, form.dataset.key, true);
  else store.addPause(id, form.elements.from.value, mode === 'range' ? form.elements.until.value : null);
  toast('Desativada. Pode reativar a qualquer momento.');
}

// ---- conditional visibility ------------------------------------------------

/** Shows or hides [data-if="field:a,b;other:c"] blocks from the form's values. */
export function syncConditions(root) {
  const form = root.matches && root.matches('form') ? root : root.querySelector('form');
  if (!form) return;
  for (const el of form.querySelectorAll('[data-if]')) {
    const ok = el.dataset.if.split(';').every((cond) => {
      const [field, vals] = cond.split(':');
      const input = form.elements[field];
      return input && vals.split(',').includes(input.value);
    });
    el.hidden = !ok;
  }
  const unit = form.querySelector('[data-unit]');
  if (unit && form.elements.scope) {
    const scope = form.elements.scope.value;
    const freq = form.elements.freq.value;
    unit.textContent = scope === 'week' ? 'semana(s)' : scope === 'month' ? 'mês(es)'
      : { daily: 'dia(s)', weekly: 'semana(s)', monthly: 'mês(es)', yearly: 'ano(s)' }[freq];
  }
}

// ---- editor ----------------------------------------------------------------

let editor = null;

const opt = (value, label, current) => `<option value="${esc(value)}"${String(value) === String(current) ? ' selected' : ''}>${esc(label)}</option>`;

function pairRow(kind, v = {}) {
  return `<div class="pair-row" data-row="${kind}">
    <input type="text" name="${kind}Label" placeholder="Título" value="${esc(v.label || '')}" aria-label="Título">
    <input type="text" name="${kind}Url" placeholder="https://…" value="${esc(v.url || '')}" aria-label="Endereço">
    <button type="button" class="icon-btn small" data-action="remove-row" aria-label="Remover">${icon('close')}</button></div>`;
}

function subRow(k = {}) {
  return `<div class="pair-row" data-row="sub" data-sub-id="${k.id || ''}">
    <input type="text" name="subTitle" placeholder="Título da subtarefa" value="${esc(k.title || '')}" aria-label="Título da subtarefa">
    ${k.id ? `<small class="muted">${esc(describeSchedule(k.schedule))}</small>` : ''}
    <button type="button" class="icon-btn small" data-action="remove-row" aria-label="Remover subtarefa">${icon('close')}</button></div>`;
}

function relRow(r = {}, selfId) {
  const { store } = ctx;
  const targets = store.state.tasks.filter((x) => x.id !== selfId && x.schedule.kind !== 'none' && x.schedule.kind !== 'inherit');
  return `<div class="pair-row rel" data-row="rel" data-rel-id="${r.id || ''}">
    <input type="text" name="relText" placeholder="O que é preciso fazer" value="${esc(r.text || '')}" aria-label="Tarefa conexa">
    <select name="relTarget" aria-label="Juntar à tarefa">${opt('', 'Tarefa independente', r.targetId || '')}${targets.map((x) => opt(x.id, `Juntar a: ${x.title}`, r.targetId || '')).join('')}</select>
    <select name="relOffset" aria-label="Quando">${OFFSETS.map(([n, l]) => opt(n, l, r.offsetDays || 0)).join('')}</select>
    <button type="button" class="icon-btn small" data-action="remove-row" aria-label="Remover tarefa conexa">${icon('close')}</button></div>`;
}

function attachmentList() {
  return editor.attachments.map((a) => `<li><span class="file">${icon('file')}<span>${esc(a.name)}</span><small>${fileSize(a.size)}</small></span><button type="button" class="icon-btn small" data-action="remove-attachment" data-file="${a.id}" aria-label="Remover ${esc(a.name)}">${icon('close')}</button></li>`).join('');
}

function renderEditor(t, isNew) {
  const { store } = ctx;
  const s = t.schedule;
  const parent = t.parentId ? store.task(t.parentId) : null;
  const base = s.date || s.start || ctx.ui.date || today();
  const kids = isNew ? [] : store.childrenOf(t.id);
  const kind = s.kind || 'none';
  const scope = s.scope || 'day';
  const freq = s.freq || 'weekly';
  const wd = s.weekdays || [dow(base)];
  const nthDefault = Math.min(4, Math.ceil(parts(base).d / 7));
  return `
  <form data-submit="save-task" data-task="${isNew ? '' : t.id}" data-parent="${t.parentId || ''}" novalidate>
    <div class="dialog-head"><h2>${isNew ? (parent ? 'Nova subtarefa' : 'Nova tarefa') : 'Editar tarefa'}</h2>
      <button type="button" class="icon-btn" data-action="close-dialog" aria-label="Fechar">${icon('close')}</button></div>
    <div class="dialog-body">
      ${parent ? `<p class="lead">Subtarefa de «${esc(parent.title)}»</p>` : ''}
      <label class="field title-field"><span>Título</span><input type="text" name="title" value="${esc(t.title || '')}" placeholder="Adicionar título" required autofocus></label>
      <div class="field-row">
        ${parent ? '' : `<label class="field"><span>Preset</span><select name="presetId">${store.state.presets.map((p) => opt(p.id, p.name, t.presetId)).join('')}</select></label>`}
        <label class="field"><span>Categoria</span><select name="categoryId">${opt('', 'Sem categoria', t.categoryId || '')}${store.state.categories.map((c) => opt(c.id, c.name, t.categoryId || '')).join('')}</select></label>
      </div>

      <fieldset class="group">
        <legend>${icon('clock')}Quando</legend>
        <div class="field-row">
          <label class="field"><span>Tipo</span><select name="kind">
            ${parent ? opt('inherit', 'Sempre com a tarefa principal', kind) : ''}
            ${opt('once', 'Pontual (uma vez)', kind)}${opt('recurring', 'Recorrente', kind)}${opt('none', 'Sem agendamento', kind)}</select></label>
          <label class="field" data-if="kind:once,recurring"><span>Integração</span><select name="scope">
            ${opt('day', 'Num dia específico', scope)}${opt('week', 'Na lista da semana', scope)}${opt('month', 'Na lista do mês', scope)}</select></label>
        </div>
        <div class="field-row" data-if="kind:once">
          <label class="field"><span>Data</span><input type="date" name="date" value="${s.date || base}"></label>
        </div>
        <div data-if="kind:recurring">
          <div class="field-row">
            <label class="field" data-if="scope:day"><span>Repete</span><select name="freq">
              ${opt('daily', 'Diariamente', freq)}${opt('weekly', 'Semanalmente', freq)}${opt('monthly', 'Mensalmente', freq)}${opt('yearly', 'Anualmente', freq)}</select></label>
            <label class="field narrow"><span>A cada</span><span class="with-unit"><input type="number" name="interval" min="1" max="99" value="${s.interval || 1}"><em data-unit>semana(s)</em></span></label>
          </div>
          <div class="weekdays" data-if="scope:day;freq:weekly" role="group" aria-label="Dias da semana">
            ${WEEK_ORDER.map((d) => `<label><input type="checkbox" name="wd" value="${d}"${wd.includes(d) ? ' checked' : ''}><span title="${WEEKDAYS[d]}">${WEEKDAYS[d].slice(0, 3)}</span></label>`).join('')}
          </div>
          <div data-if="scope:day;freq:monthly">
            <label class="radio"><input type="radio" name="monthMode" value="day"${s.monthMode !== 'nth' ? ' checked' : ''}><span>No dia</span>
              <select name="monthDay" aria-label="Dia do mês">${Array.from({ length: 31 }, (_, i) => opt(i + 1, i + 1, s.monthDay || parts(base).d)).join('')}${opt(-1, 'último dia', s.monthDay)}</select></label>
            <label class="radio"><input type="radio" name="monthMode" value="nth"${s.monthMode === 'nth' ? ' checked' : ''}><span>Na</span>
              <select name="nth" aria-label="Ordem">${[[1, '1.ª'], [2, '2.ª'], [3, '3.ª'], [4, '4.ª'], [-1, 'última']].map(([n, l]) => opt(n, l, s.nth || nthDefault)).join('')}</select>
              <select name="nthWeekday" aria-label="Dia da semana">${WEEK_ORDER.map((d) => opt(d, WEEKDAYS[d], s.nthWeekday == null ? dow(base) : s.nthWeekday)).join('')}</select></label>
          </div>
          <div class="field-row">
            <label class="field"><span>Início</span><input type="date" name="start" value="${s.start || base}"></label>
            <label class="field"><span>Fim (opcional)</span><input type="date" name="end" value="${s.end || ''}"></label>
          </div>
        </div>
        <div class="field-row" data-if="kind:once,recurring;scope:day">
          <label class="field"><span>Hora (opcional)</span><input type="time" name="time" value="${s.time || ''}"></label>
          <label class="field narrow"><span>Duração</span><span class="with-unit"><input type="number" name="duration" min="5" max="1440" step="5" value="${s.duration || 30}"><em>min</em></span></label>
        </div>
        <p class="hint" data-if="kind:once,recurring;scope:day">Sem hora, a tarefa entra na lista do dia. Com hora, fica marcada no calendário.</p>
        <p class="hint" data-if="kind:once,recurring;scope:week,month">A tarefa fica na lista da semana ou do mês, para fazer quando for mais conveniente.</p>
        <p class="hint" data-if="kind:none">Sem agendamento, a tarefa serve de ficha e de agrupador: as subtarefas podem ter periodicidades próprias.</p>
      </fieldset>

      <label class="field"><span>Descrição e instruções</span><textarea name="description" rows="4">${esc(t.description || '')}</textarea></label>
      <label class="field"><span>Materiais necessários (um por linha)</span><textarea name="materials" rows="3">${esc((t.materials || []).join('\n'))}</textarea></label>

      ${parent ? '' : `<fieldset class="group"><legend>${icon('tasks')}Subtarefas</legend>
        <div id="rows-sub">${kids.map(subRow).join('')}</div>
        <button type="button" class="btn text" data-action="add-row" data-kind="sub">${icon('plus')}Adicionar subtarefa</button>
        <p class="hint">As novas subtarefas acompanham a tarefa principal. Para lhes dar periodicidade própria, edite-as na ficha.</p></fieldset>`}

      <fieldset class="group"><legend>${icon('connect')}Tarefas conexas</legend>
        <div id="rows-rel">${(t.related || []).map((r) => relRow(r, t.id)).join('')}</div>
        <button type="button" class="btn text" data-action="add-row" data-kind="rel">${icon('plus')}Adicionar tarefa conexa</button>
        <p class="hint">Aparecem sempre que esta tarefa acontece. Por exemplo: no dia do treino, incluir o equipamento ao preparar a mochila.</p></fieldset>

      <fieldset class="group"><legend>${icon('video')}Vídeos instrucionais</legend>
        <div id="rows-video">${(t.videos || []).map((v) => pairRow('video', v)).join('')}</div>
        <button type="button" class="btn text" data-action="add-row" data-kind="video">${icon('plus')}Adicionar vídeo</button></fieldset>

      <fieldset class="group"><legend>${icon('link')}Links</legend>
        <div id="rows-link">${(t.links || []).map((l) => pairRow('link', l)).join('')}</div>
        <button type="button" class="btn text" data-action="add-row" data-kind="link">${icon('plus')}Adicionar link</button></fieldset>

      <fieldset class="group"><legend>${icon('file')}Documentos anexos</legend>
        <ul class="files edit" id="attachment-list">${attachmentList()}</ul>
        <label class="btn text file-pick">${icon('upload')}Anexar documento<input type="file" id="attachment-input" data-change="add-attachment" multiple hidden></label>
        <p class="hint">Manuais, guias ou outros ficheiros (até 15 MB cada). Ficam guardados neste navegador.</p></fieldset>

      <label class="field"><span>Notas</span><textarea name="notes" rows="3">${esc(t.notes || '')}</textarea></label>
    </div>
    <div class="dialog-foot">
      <button type="button" class="btn text" data-action="close-dialog">Cancelar</button>
      <button type="submit" class="btn primary">Guardar</button>
    </div>
  </form>`;
}

/**
 * Opens the editor for an existing task ({ taskId }) or a new one
 * ({ parentId, presetId, date, time, scope }).
 */
export function openEditor(o = {}) {
  const { store } = ctx;
  let t = o.taskId ? store.task(o.taskId) : null;
  const isNew = !t;
  if (isNew) {
    const parent = o.parentId ? store.task(o.parentId) : null;
    const preset = parent ? parent.presetId : o.presetId || (store.state.presets.find((p) => p.active) || store.state.presets[0] || {}).id;
    if (!preset) { toast('Crie primeiro um preset.', 'error'); return null; }
    const date = o.date || ctx.ui.date || today();
    t = {
      title: '', presetId: preset, parentId: parent ? parent.id : null, categoryId: parent ? parent.categoryId : null,
      schedule: parent ? { kind: 'inherit' } : { kind: 'once', scope: o.scope || 'day', date, time: o.time || '', duration: 30 },
      related: [], links: [], videos: [], materials: [], attachments: [],
    };
  }
  editor = { attachments: [...(t.attachments || [])], added: [], saved: false, taskId: isNew ? null : t.id };
  const state = editor;
  const dlg = openDialog({
    cls: 'dialog-editor modal-strict',
    label: isNew ? 'Nova tarefa' : 'Editar tarefa',
    render: () => renderEditor(t, isNew),
    onClose: () => {
      if (!state.saved) for (const id of state.added) ctx.files.remove(id);
      if (editor === state) editor = null;
    },
  });
  syncConditions(dlg.el);
  return dlg;
}

export function addEditorRow(kind, form) {
  const host = form.querySelector(`#rows-${kind}`);
  const html = kind === 'sub' ? subRow() : kind === 'rel' ? relRow({}, form.dataset.task) : pairRow(kind);
  host.insertAdjacentHTML('beforeend', html);
  host.lastElementChild.querySelector('input').focus();
}

export async function addAttachments(input) {
  if (!editor) return;
  for (const f of input.files) {
    if (f.size > 15 * 1024 * 1024) { toast(`«${f.name}» tem mais de 15 MB.`, 'error'); continue; }
    const rec = { id: uid('f'), name: f.name, type: f.type || 'application/octet-stream', size: f.size, dataUrl: await readAsDataUrl(f) };
    await ctx.files.put(rec);
    editor.added.push(rec.id);
    editor.attachments.push({ id: rec.id, name: rec.name, type: rec.type, size: rec.size });
  }
  input.value = '';
  document.getElementById('attachment-list').innerHTML = attachmentList();
}

export function removeAttachment(id) {
  if (!editor) return;
  editor.attachments = editor.attachments.filter((a) => a.id !== id);
  document.getElementById('attachment-list').innerHTML = attachmentList();
}

function readSchedule(f) {
  const kind = f.elements.kind.value;
  if (kind === 'none' || kind === 'inherit') return { kind };
  const scope = f.elements.scope.value;
  const s = { kind, scope };
  if (scope === 'day') {
    s.time = f.elements.time.value || null;
    s.duration = Number(f.elements.duration.value) || 30;
  }
  if (kind === 'once') {
    s.date = f.elements.date.value;
    return s;
  }
  s.start = f.elements.start.value;
  s.end = f.elements.end.value || null;
  s.interval = Number(f.elements.interval.value) || 1;
  if (scope === 'day') {
    s.freq = f.elements.freq.value;
    if (s.freq === 'weekly') s.weekdays = [...f.querySelectorAll('input[name=wd]:checked')].map((i) => Number(i.value));
    if (s.freq === 'monthly') {
      s.monthMode = f.elements.monthMode.value;
      s.monthDay = Number(f.elements.monthDay.value);
      s.nth = Number(f.elements.nth.value);
      s.nthWeekday = Number(f.elements.nthWeekday.value);
    }
  }
  return s;
}

const pairs = (f, kind) => [...f.querySelectorAll(`[data-row="${kind}"]`)].map((r) => ({
  label: r.querySelector(`[name=${kind}Label]`).value, url: r.querySelector(`[name=${kind}Url]`).value,
}));

/** Saves the editor form. Returns the saved task, or null when invalid. */
export function submitEditor(form) {
  const { store } = ctx;
  const id = form.dataset.task || null;
  const title = form.elements.title.value.trim();
  if (!title) {
    toast('Dê um título à tarefa.', 'error');
    form.elements.title.focus();
    return null;
  }
  const schedule = readSchedule(form);
  if (schedule.kind === 'recurring' && schedule.scope === 'day' && schedule.freq === 'weekly' && !schedule.weekdays.length) {
    toast('Escolha pelo menos um dia da semana.', 'error');
    return null;
  }
  const before = id ? store.task(id) : null;
  const oldFiles = before ? [...before.attachments] : [];
  const input = {
    id: id || undefined,
    parentId: form.dataset.parent || null,
    title,
    presetId: form.elements.presetId ? form.elements.presetId.value : (before ? before.presetId : store.task(form.dataset.parent).presetId),
    categoryId: form.elements.categoryId.value || null,
    schedule,
    description: form.elements.description.value,
    materials: form.elements.materials.value.split('\n'),
    notes: form.elements.notes.value,
    links: pairs(form, 'link'),
    videos: pairs(form, 'video'),
    attachments: editor ? editor.attachments : [],
    related: [...form.querySelectorAll('[data-row="rel"]')].map((r) => {
      const old = before ? before.related.find((x) => x.id === r.dataset.relId) : null;
      return {
        id: r.dataset.relId || undefined,
        text: r.querySelector('[name=relText]').value,
        targetId: r.querySelector('[name=relTarget]').value || null,
        offsetDays: Number(r.querySelector('[name=relOffset]').value),
        pauses: old ? old.pauses : [],
      };
    }),
  };
  let saved;
  try {
    saved = store.saveTask(input);
  } catch (e) {
    toast(e.message, 'error');
    return null;
  }
  const kept = new Set(saved.attachments.map((a) => a.id));
  for (const a of oldFiles) if (!kept.has(a.id)) ctx.files.remove(a.id);
  if (!saved.parentId && form.querySelector('#rows-sub')) {
    const rows = [...form.querySelectorAll('[data-row="sub"]')];
    const keep = new Set(rows.map((r) => r.dataset.subId).filter(Boolean));
    for (const k of store.childrenOf(saved.id)) if (!keep.has(k.id)) store.deleteTask(k.id);
    rows.forEach((r, i) => {
      const subTitle = r.querySelector('[name=subTitle]').value.trim();
      const sid = r.dataset.subId;
      if (sid) {
        if (subTitle) store.saveTask({ id: sid, title: subTitle, order: i + 1 });
      } else if (subTitle) {
        store.saveTask({ parentId: saved.id, presetId: saved.presetId, categoryId: saved.categoryId, title: subTitle, schedule: { kind: 'inherit' }, order: i + 1 });
      }
    });
  }
  if (editor) editor.saved = true;
  toast('Tarefa guardada.');
  return saved;
}

// ---- preset dialog ---------------------------------------------------------

export function openPresetDialog(presetId) {
  const { store } = ctx;
  const p = presetId ? store.preset(presetId) : { name: '', description: '', color: PALETTE[store.state.presets.length % PALETTE.length] };
  return openDialog({
    cls: 'dialog-small',
    label: 'Preset',
    render: () => `
      <form data-submit="save-preset" data-preset="${presetId || ''}">
        <div class="dialog-head"><h2>${presetId ? 'Editar preset' : 'Novo preset'}</h2></div>
        <div class="dialog-body">
          <label class="field"><span>Nome</span><input type="text" name="name" value="${esc(p.name)}" required autofocus></label>
          <label class="field"><span>Descrição</span><textarea name="description" rows="2">${esc(p.description || '')}</textarea></label>
          <div class="field"><span>Cor</span><div class="palette">${PALETTE.map((c) => `<label><input type="radio" name="color" value="${c}"${c === p.color ? ' checked' : ''}><i style="--c:${c}"></i></label>`).join('')}</div></div>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn text" data-action="close-dialog">Cancelar</button>
          <button type="submit" class="btn primary">Guardar</button>
        </div>
      </form>`,
  });
}

export async function deleteTaskFlow(taskId) {
  const { store } = ctx;
  const t = store.task(taskId);
  if (!t) return false;
  const n = store.childrenOf(taskId).length;
  const ok = await confirmDialog({
    title: 'Eliminar tarefa',
    text: `Eliminar «${t.title}»${n ? ` e as suas ${n} subtarefa(s)` : ''}? Esta ação não pode ser anulada. Se só quer deixar de a ver, pode desativá-la.`,
    ok: 'Eliminar', danger: true,
  });
  if (ok) store.deleteTask(taskId);
  return ok;
}

export { cap };
