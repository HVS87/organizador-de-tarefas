// Small UI helpers: escaping, icons, dialogs, toasts and downloads.

export function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Multi-line plain text to HTML, keeping line breaks. */
export function nl2br(v) {
  return esc(v).replace(/\n/g, '<br>');
}

const ICONS = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  print: '<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2"/><path d="M7 14h10v6H7z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  pause: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>',
  play: '<circle cx="12" cy="12" r="8.5"/><path d="M10.5 8.5l5 3.5-5 3.5z"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  list: '<path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20"/><path d="M4 6.5l1.2 1.2 2-2.4M4 12l1.2 1.2 2-2.4M4 17.5l1.2 1.2 2-2.4"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 12l3 3 5-6"/>',
  layers: '<path d="M12 4l8.5 4.5L12 13 3.5 8.5 12 4z"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>',
  upload: '<path d="M12 16V5M7.5 9L12 4.5 16.5 9M5 20h14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  video: '<rect x="3.5" y="6" width="12.5" height="12" rx="2"/><path d="M16 10.5l4.5-2.5v8L16 13.5"/>',
  file: '<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5v4h4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  repeat: '<path d="M5 11V9.5A2.5 2.5 0 0 1 7.5 7H19M16 4l3 3-3 3M19 13v1.5a2.5 2.5 0 0 1-2.5 2.5H5M8 20l-3-3 3-3"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M5 15.5V6.5a2 2 0 0 1 2-2h8.5"/>',
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4V8z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5"/>',
  connect: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M6 8.5V14a4 4 0 0 0 4 4h5.5"/>',
  backpack: '<path d="M7 9a5 5 0 0 1 10 0v10a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19V9z"/><path d="M10 5.5V4h4v1.5M9.5 14h5v3h-5zM4.5 11v6M19.5 11v6"/>',
  broom: '<path d="M19.5 3.5l-8 8"/><path d="M9 9.5l5.5 5.5-2 5.5H5l-1.5-3.5L9 9.5z"/><path d="M8 20.5l1-3M11 20.5l.5-2.5"/>',
  bottle: '<path d="M10 3.5h4v3h-4zM8.5 6.5h7l1 3.5v8.5a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V10l1-3.5zM7.5 13h3.5M7.5 16h2.5"/>',
  plug: '<path d="M9 3.5v5M15 3.5v5M6.5 8.5h11v3.5a5.5 5.5 0 0 1-11 0V8.5zM12 17.5v3.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  logo: '<rect x="3.5" y="4.5" width="17" height="16" rx="3.5"/><path d="M3.5 9.5h17" /><path d="M8 14.5l2.6 2.6L16 12"/>',
};

export function icon(name, cls = '') {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// ---- dialogs ---------------------------------------------------------------

const stack = [];

/**
 * Opens a modal dialog. `render` returns the inner HTML and is called again on
 * refresh(), so dialogs that mirror the state can stay current.
 */
export function openDialog({ render, cls = '', onClose, label = '' }) {
  const el = document.createElement('dialog');
  el.className = `dialog ${cls}`;
  if (label) el.setAttribute('aria-label', label);
  const dlg = {
    el,
    refresh() {
      const sc = el.querySelector('.dialog-body');
      const top = sc ? sc.scrollTop : 0;
      el.innerHTML = render();
      const sc2 = el.querySelector('.dialog-body');
      if (sc2) sc2.scrollTop = top;
    },
    close() {
      if (el.open) el.close();
      cleanup();
    },
  };
  // Runs once, whether the dialog is closed from code or with the Escape key.
  function cleanup() {
    const i = stack.indexOf(dlg);
    if (i < 0) return;
    stack.splice(i, 1);
    const note = el.querySelector('#toast');
    if (note) (topDialog() ? topDialog().el : document.body).appendChild(note);
    el.remove();
    if (onClose) onClose();
  }
  el.innerHTML = render();
  el.addEventListener('close', cleanup);
  el.addEventListener('mousedown', (e) => { dlg.downOnBackdrop = e.target === el; });
  el.addEventListener('click', (e) => {
    if (e.target === el && dlg.downOnBackdrop && !el.classList.contains('modal-strict')) dlg.close();
  });
  document.body.appendChild(el);
  stack.push(dlg);
  el.showModal();
  return dlg;
}

export function topDialog() {
  return stack[stack.length - 1] || null;
}

export function dialogs() {
  return stack;
}

export function closeAllDialogs() {
  for (const d of [...stack]) d.close();
}

export function confirmDialog({ title, text, ok = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const dlg = openDialog({
      cls: 'dialog-small modal-strict',
      label: title,
      onClose: () => resolve(result),
      render: () => `
        <div class="dialog-head"><h2>${esc(title)}</h2></div>
        <div class="dialog-body"><p>${esc(text)}</p></div>
        <div class="dialog-foot">
          <button class="btn text" data-confirm="no">Cancelar</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" data-confirm="yes">${esc(ok)}</button>
        </div>`,
    });
    dlg.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-confirm]');
      if (!b) return;
      result = b.dataset.confirm === 'yes';
      dlg.close();
    });
  });
}

let toastTimer = null;
export function toast(message, kind = '') {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  // Inside the top dialog when one is open, so it is not hidden behind it.
  const host = topDialog() ? topDialog().el : document.body;
  if (el.parentElement !== host) host.appendChild(el);
  el.textContent = message;
  el.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 3500);
}

export function download(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  window.__lastDownload = { filename, type, content: typeof content === 'string' ? content : null };
}

export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => resolve(input.files[0] || null));
    input.click();
  });
}

export function slug(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ficheiro';
}

export function safeUrl(url) {
  const u = String(url || '').trim();
  if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(u)) return `https://${u}`;
  return '';
}

/** Embeddable player address for the common video sites, or null. */
export function videoEmbed(url) {
  const u = safeUrl(url);
  let m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  m = u.match(/vimeo\.com\/(\d+)/i);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return null;
}

export function fileSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}
