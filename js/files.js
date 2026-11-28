// Attached documents live in IndexedDB so large files stay out of the main state.

const DB_NAME = 'organizador-ficheiros';
const STORE = 'ficheiros';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req ? req.result : undefined); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export const files = {
  put: (file) => run('readwrite', (s) => s.put(file)),
  get: (id) => run('readonly', (s) => s.get(id)),
  remove: (id) => run('readwrite', (s) => s.delete(id)).catch(() => {}),
  clear: () => run('readwrite', (s) => s.clear()),
};

export function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** In-memory stand-in, used where IndexedDB is unavailable. */
export function memoryFiles() {
  const map = new Map();
  return {
    put: async (f) => { map.set(f.id, f); },
    get: async (id) => map.get(id),
    remove: async (id) => { map.delete(id); },
    clear: async () => { map.clear(); },
    map,
  };
}
