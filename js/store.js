// Application state: persistence, mutations, and preset import/export.

import { addDays, isDate, periodKey, today } from './dates.js';
import { normalizeSchedule } from './engine.js';

export const STORAGE_KEY = 'organizador.estado.v1';
export const PRESET_FORMAT = 'organizador-preset';
export const BACKUP_FORMAT = 'organizador-backup';

export const PALETTE = ['#d93025', '#e67c73', '#f4511e', '#f6bf26', '#33b679', '#0b8043', '#039be5', '#3f51b5', '#7986cb', '#8e24aa', '#ad1457', '#795548', '#616161', '#00897b'];
export const SHAPES = ['●', '■', '▲', '◆', '★', '✚', '○', '□', '△', '◇', '☆', '✖', '◐', '▼'];

export function uid(prefix = 'i') {
  const rnd = globalThis.crypto && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rnd}`;
}

export function emptyState() {
  return {
    version: 1,
    categories: [{ id: uid('c'), name: 'Geral', color: '#039be5', shape: '●' }],
    presets: [{ id: uid('p'), name: 'As minhas tarefas', color: '#3f51b5', active: true, description: '' }],
    tasks: [],
    skips: {},
    done: {},
  };
}

const str = (v) => (typeof v === 'string' ? v : '');
const list = (v) => (Array.isArray(v) ? v : []);

export function normalizeTask(t) {
  return {
    id: t.id || uid('t'),
    presetId: t.presetId,
    parentId: t.parentId || null,
    title: str(t.title).trim() || 'Sem título',
    categoryId: t.categoryId || null,
    description: str(t.description),
    materials: list(t.materials).map((m) => str(m).trim()).filter(Boolean),
    links: list(t.links).filter((l) => l && str(l.url).trim()).map((l) => ({ label: str(l.label).trim(), url: str(l.url).trim() })),
    videos: list(t.videos).filter((l) => l && str(l.url).trim()).map((l) => ({ label: str(l.label).trim(), url: str(l.url).trim() })),
    attachments: list(t.attachments).filter((a) => a && a.id).map((a) => ({ id: a.id, name: str(a.name), type: str(a.type), size: Number(a.size) || 0 })),
    notes: str(t.notes),
    schedule: normalizeSchedule(t.schedule),
    related: list(t.related).filter((r) => r && str(r.text).trim()).map((r) => ({
      id: r.id || uid('r'),
      text: str(r.text).trim(),
      targetId: r.targetId || null,
      offsetDays: Math.max(-7, Math.min(7, Math.round(Number(r.offsetDays) || 0))),
      pauses: normalizePauses(r.pauses),
    })),
    pauses: normalizePauses(t.pauses),
    order: Number(t.order) || 0,
  };
}

function normalizePauses(pauses) {
  return list(pauses).filter((p) => p && isDate(p.from)).map((p) => ({
    id: p.id || uid('z'), from: p.from, until: isDate(p.until) ? p.until : null,
  }));
}

function validateSchedule(s, title) {
  if (s.kind === 'once' && !isDate(s.date)) throw new Error(`"${title}": indique a data da tarefa.`);
  if (s.kind === 'recurring') {
    if (!isDate(s.start)) throw new Error(`"${title}": indique a data de início da recorrência.`);
    if (s.end && (!isDate(s.end) || s.end < s.start)) throw new Error(`"${title}": a data de fim tem de ser posterior ao início.`);
  }
  if (s.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)) throw new Error(`"${title}": hora inválida.`);
}

/** Checks the shape of an imported preset and throws a readable error. */
export function validatePreset(data) {
  if (!data || typeof data !== 'object' || data.format !== PRESET_FORMAT) {
    throw new Error('O ficheiro não é um preset válido.');
  }
  if (!data.preset || !str(data.preset.name).trim()) throw new Error('O preset não tem nome.');
  if (!Array.isArray(data.tasks)) throw new Error('O preset não tem lista de tarefas.');
  const ids = new Set();
  for (const t of data.tasks) {
    if (!t || !t.id || !str(t.title).trim()) throw new Error('O preset contém uma tarefa sem identificador ou título.');
    if (ids.has(t.id)) throw new Error(`O preset contém tarefas repetidas (${t.title}).`);
    ids.add(t.id);
  }
  for (const t of data.tasks) {
    if (t.parentId && !ids.has(t.parentId)) throw new Error(`A subtarefa "${t.title}" não tem tarefa principal.`);
    validateSchedule(normalizeSchedule(t.schedule), t.title);
  }
  return true;
}

export function createStore(storage = globalThis.localStorage, files = null) {
  const listeners = new Set();
  let state = load();

  function load() {
    try {
      const raw = storage && storage.getItem(STORAGE_KEY);
      if (raw) return migrate(JSON.parse(raw));
    } catch (e) {
      console.warn('Não foi possível ler os dados guardados.', e);
    }
    return emptyState();
  }

  function migrate(s) {
    const base = emptyState();
    const out = {
      version: 1,
      categories: list(s.categories).length ? s.categories : base.categories,
      presets: list(s.presets).length ? s.presets : base.presets,
      tasks: list(s.tasks).map(normalizeTask),
      skips: s.skips && typeof s.skips === 'object' ? s.skips : {},
      done: s.done && typeof s.done === 'object' ? s.done : {},
    };
    return out;
  }

  function commit() {
    try {
      if (storage) storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Não foi possível guardar os dados.', e);
    }
    for (const fn of listeners) fn(state);
  }

  const task = (id) => state.tasks.find((t) => t.id === id) || null;
  const preset = (id) => state.presets.find((p) => p.id === id) || null;
  const category = (id) => state.categories.find((c) => c.id === id) || null;
  const childrenOf = (id) => state.tasks.filter((t) => t.parentId === id).sort((a, b) => a.order - b.order);

  /** A task or a related item, whichever owns the id. */
  function entity(id) {
    const t = task(id);
    if (t) return t;
    for (const x of state.tasks) {
      const r = x.related.find((y) => y.id === id);
      if (r) return r;
    }
    return null;
  }

  function nextOrder(parentId) {
    const sibs = state.tasks.filter((t) => t.parentId === parentId);
    return sibs.reduce((m, t) => Math.max(m, t.order), 0) + 1;
  }

  function saveTask(input) {
    const existing = input.id ? task(input.id) : null;
    const merged = normalizeTask({ ...(existing || {}), ...input });
    if (!preset(merged.presetId)) throw new Error('Escolha um preset para a tarefa.');
    if (merged.parentId) {
      const parent = task(merged.parentId);
      if (!parent) throw new Error('A tarefa principal já não existe.');
      if (parent.parentId) throw new Error('Uma subtarefa não pode ter subtarefas.');
      merged.presetId = parent.presetId;
    } else if (merged.schedule.kind === 'inherit') {
      merged.schedule = { kind: 'none' };
    }
    validateSchedule(merged.schedule, merged.title);
    if (existing) {
      Object.assign(existing, merged);
      for (const c of childrenOf(existing.id)) c.presetId = existing.presetId;
    } else {
      if (!merged.order) merged.order = nextOrder(merged.parentId);
      state.tasks.push(merged);
    }
    commit();
    return task(merged.id);
  }

  function purgeKeys(ids) {
    for (const map of [state.skips, state.done]) {
      for (const k of Object.keys(map)) {
        if (ids.has(k.split('|')[0])) delete map[k];
      }
    }
  }

  function removeTasks(ids) {
    const gone = new Set(ids);
    for (const t of state.tasks) if (t.parentId && gone.has(t.parentId)) gone.add(t.id);
    const purge = new Set(gone);
    for (const t of state.tasks) {
      if (!gone.has(t.id)) continue;
      for (const r of t.related) purge.add(r.id);
      for (const a of t.attachments) if (files) files.remove(a.id);
    }
    state.tasks = state.tasks.filter((t) => !gone.has(t.id));
    for (const t of state.tasks) for (const r of t.related) if (gone.has(r.targetId)) r.targetId = null;
    purgeKeys(purge);
  }

  function deleteTask(id) {
    removeTasks([id]);
    commit();
  }

  // ---- activation ---------------------------------------------------------

  function setSkip(entityId, key, skipped) {
    const k = `${entityId}|${key}`;
    if (skipped) state.skips[k] = true;
    else delete state.skips[k];
    commit();
  }

  function addPause(entityId, from, until = null) {
    const e = entity(entityId);
    if (!e) throw new Error('Tarefa não encontrada.');
    if (!isDate(from)) throw new Error('Indique a data de início.');
    if (until && (!isDate(until) || until < from)) throw new Error('A data de fim tem de ser igual ou posterior ao início.');
    const p = { id: uid('z'), from, until: until || null };
    e.pauses.push(p);
    commit();
    return p;
  }

  function removePause(entityId, pauseId) {
    const e = entity(entityId);
    if (!e) return;
    e.pauses = e.pauses.filter((p) => p.id !== pauseId);
    commit();
  }

  /** Ends whatever is switching the entity off on the date; history is kept. */
  function reactivate(entityId, key = today(), scope = 'day') {
    const e = entity(entityId);
    if (!e) return;
    delete state.skips[`${entityId}|${key}`];
    e.pauses = e.pauses.flatMap((p) => {
      const from = periodKey(scope, p.from);
      const covers = key >= from && (!p.until || key <= p.until);
      if (!covers) return [p];
      if (from < key) return [{ ...p, until: addDays(key, -1) }];
      return [];
    });
    commit();
  }

  function toggleDone(doneKey, value) {
    const v = value == null ? !state.done[doneKey] : value;
    if (v) state.done[doneKey] = true;
    else delete state.done[doneKey];
    commit();
    return v;
  }

  // ---- presets and categories --------------------------------------------

  function savePreset(input) {
    const name = str(input.name).trim();
    if (!name) throw new Error('Dê um nome ao preset.');
    let p = input.id ? preset(input.id) : null;
    if (p) {
      Object.assign(p, { name, color: input.color || p.color, description: str(input.description) });
    } else {
      p = { id: uid('p'), name, color: input.color || PALETTE[state.presets.length % PALETTE.length], active: true, description: str(input.description) };
      state.presets.push(p);
    }
    commit();
    return p;
  }

  function setPresetActive(id, active) {
    const p = preset(id);
    if (p) p.active = !!active;
    commit();
  }

  function deletePreset(id) {
    removeTasks(state.tasks.filter((t) => t.presetId === id).map((t) => t.id));
    state.presets = state.presets.filter((p) => p.id !== id);
    commit();
  }

  function saveCategory(input) {
    const name = str(input.name).trim();
    if (!name) throw new Error('Dê um nome à categoria.');
    let c = input.id ? category(input.id) : null;
    if (c) {
      Object.assign(c, { name, color: input.color || c.color, shape: input.shape || c.shape });
    } else {
      const n = state.categories.length;
      c = { id: uid('c'), name, color: input.color || PALETTE[n % PALETTE.length], shape: input.shape || SHAPES[n % SHAPES.length] };
      state.categories.push(c);
    }
    commit();
    return c;
  }

  function deleteCategory(id) {
    state.categories = state.categories.filter((c) => c.id !== id);
    for (const t of state.tasks) if (t.categoryId === id) t.categoryId = null;
    commit();
  }

  // ---- import / export ----------------------------------------------------

  async function collectFiles(tasks) {
    const out = [];
    if (!files) return out;
    for (const t of tasks) {
      for (const a of t.attachments) {
        const f = await files.get(a.id);
        if (f) out.push({ id: a.id, name: f.name, type: f.type, size: f.size, dataUrl: f.dataUrl });
      }
    }
    return out;
  }

  async function exportPreset(id) {
    const p = preset(id);
    if (!p) throw new Error('Preset não encontrado.');
    const tasks = state.tasks.filter((t) => t.presetId === id);
    const used = new Set(tasks.map((t) => t.categoryId).filter(Boolean));
    return {
      format: PRESET_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      preset: { name: p.name, color: p.color, description: p.description || '' },
      categories: state.categories.filter((c) => used.has(c.id)),
      tasks: JSON.parse(JSON.stringify(tasks)),
      files: await collectFiles(tasks),
    };
  }

  /** Adds a preset from exported data (or a built-in template) under fresh ids. */
  async function importPreset(data, opts = {}) {
    validatePreset(data);
    const catMap = new Map();
    for (const c of list(data.categories)) {
      const name = str(c.name).trim();
      if (!name) continue;
      let mine = state.categories.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!mine) {
        const n = state.categories.length;
        mine = { id: uid('c'), name, color: c.color || PALETTE[n % PALETTE.length], shape: c.shape || SHAPES[n % SHAPES.length] };
        state.categories.push(mine);
      }
      catMap.set(c.id, mine.id);
    }
    let name = str(data.preset.name).trim();
    const names = new Set(state.presets.map((p) => p.name));
    if (names.has(name)) {
      let i = 2;
      while (names.has(`${name} (${i})`)) i++;
      name = `${name} (${i})`;
    }
    const p = {
      id: uid('p'), name,
      color: data.preset.color || PALETTE[state.presets.length % PALETTE.length],
      active: opts.active !== false,
      description: str(data.preset.description),
    };
    const idMap = new Map(data.tasks.map((t) => [t.id, uid('t')]));
    const fileMap = new Map();
    for (const f of list(data.files)) {
      if (!files || !f || !f.id || !f.dataUrl) continue;
      const nid = uid('f');
      await files.put({ id: nid, name: f.name, type: f.type, size: f.size, dataUrl: f.dataUrl });
      fileMap.set(f.id, nid);
    }
    const tasks = data.tasks.map((t) => normalizeTask({
      ...t,
      id: idMap.get(t.id),
      presetId: p.id,
      parentId: t.parentId ? idMap.get(t.parentId) : null,
      categoryId: catMap.get(t.categoryId) || null,
      attachments: list(t.attachments).filter((a) => fileMap.has(a.id)).map((a) => ({ ...a, id: fileMap.get(a.id) })),
      related: list(t.related).map((r) => ({ ...r, id: uid('r'), targetId: idMap.get(r.targetId) || null, pauses: list(r.pauses).map((z) => ({ ...z, id: uid('z') })) })),
      pauses: list(t.pauses).map((z) => ({ ...z, id: uid('z') })),
    }));
    state.presets.push(p);
    state.tasks.push(...tasks);
    commit();
    return p;
  }

  async function exportBackup() {
    return {
      format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(),
      state: JSON.parse(JSON.stringify(state)),
      files: await collectFiles(state.tasks),
    };
  }

  async function importBackup(data) {
    if (!data || data.format !== BACKUP_FORMAT || !data.state || !Array.isArray(data.state.tasks)) {
      throw new Error('O ficheiro não é uma cópia de segurança válida.');
    }
    if (files) {
      await files.clear();
      for (const f of list(data.files)) if (f && f.id && f.dataUrl) await files.put(f);
    }
    state = migrate(data.state);
    commit();
  }

  async function reset() {
    if (files) await files.clear();
    state = emptyState();
    commit();
  }

  return {
    get state() { return state; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    task, preset, category, childrenOf, entity,
    saveTask, deleteTask,
    setSkip, addPause, removePause, reactivate, toggleDone,
    savePreset, setPresetActive, deletePreset,
    saveCategory, deleteCategory,
    exportPreset, importPreset, exportBackup, importBackup, reset,
  };
}
