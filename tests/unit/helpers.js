import { createStore } from '../../js/store.js';
import { memoryFiles } from '../../js/files.js';

export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    map,
  };
}

export function newStore() {
  const storage = memoryStorage();
  const files = memoryFiles();
  const store = createStore(storage, files);
  const presetId = store.state.presets[0].id;
  const add = (title, schedule, extra = {}) => store.saveTask({ presetId, title, schedule, ...extra });
  return { store, storage, files, presetId, add };
}

export const daily = (extra = {}) => ({ kind: 'recurring', scope: 'day', freq: 'daily', interval: 1, start: '2026-01-01', ...extra });
export const weekly = (weekdays, extra = {}) => ({ kind: 'recurring', scope: 'day', freq: 'weekly', interval: 1, weekdays, start: '2026-01-05', ...extra });
export const weekList = (extra = {}) => ({ kind: 'recurring', scope: 'week', interval: 1, start: '2026-01-01', ...extra });
export const monthList = (extra = {}) => ({ kind: 'recurring', scope: 'month', interval: 1, start: '2026-01-01', ...extra });
