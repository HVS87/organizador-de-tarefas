// Shared set-up for the browser tests: a local server, one browser, and a
// fresh page per test with the clock fixed on Tuesday, 1 December 2026.

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer } from '../../scripts/serve.mjs';

export const TODAY = '2026-12-01';
const NOW = new Date(2026, 11, 1, 10, 0, 0);

let shared = null;

async function launch() {
  const wanted = process.env.E2E_CHANNEL;
  const channels = wanted ? [wanted] : ['msedge', 'chrome', undefined];
  let last;
  for (const channel of channels) {
    try {
      return await chromium.launch(channel === 'bundled' || !channel ? {} : { channel });
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export async function start() {
  if (!shared) {
    const { server, port } = await startServer(0);
    shared = { server, base: `http://127.0.0.1:${port}/`, browser: await launch() };
  }
  return shared;
}

export async function stop() {
  if (!shared) return;
  await shared.browser.close();
  await new Promise((r) => shared.server.close(r));
  shared = null;
}

/**
 * Opens the app with empty storage. `templates` lists built-in presets to
 * install first: 'crianca', 'limpeza', 'eletro'.
 */
export async function openApp({ templates = [], viewport = { width: 1440, height: 900 }, hash = '' } = {}) {
  const { browser, base } = await start();
  const context = await browser.newContext({ viewport, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', acceptDownloads: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => {
    // The print dialog cannot be driven from a test: record the call instead.
    // Tests fire `afterprint` themselves when they need the printing state cleared.
    window.print = () => { window.__printed = (window.__printed || 0) + 1; };
  });
  await page.goto(base + hash);
  await page.waitForSelector('#main[data-view]');
  if (templates.length) {
    await page.evaluate(async (ids) => {
      const { TEMPLATES } = await import('./js/templates.js');
      for (const id of ids) await window.organizador.store.importPreset(TEMPLATES.find((t) => t.id === id).data);
    }, templates);
  }
  const close = async () => {
    await context.close();
    assert.deepEqual(errors, [], 'sem erros na consola');
  };
  return { page, context, base, errors, close };
}

/** Runs a test body against a fresh app and always closes the context. */
export function withApp(opts, fn) {
  return async () => {
    const app = await openApp(opts);
    try {
      await fn(app.page, app);
    } finally {
      await app.close();
    }
  };
}

export const go = (page, view, date = TODAY) => page.evaluate(([v, d]) => window.organizador.go(v, d), [view, date]);

export const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.organizador.store.state)));

export const taskByTitle = async (page, title) => (await state(page)).tasks.find((t) => t.title === title);

/** Fills and saves the task editor. Only the given fields are touched. */
export async function fillEditor(page, f) {
  const form = page.locator('dialog.dialog-editor form');
  await form.waitFor();
  if (f.title != null) await form.locator('[name=title]').fill(f.title);
  if (f.preset) await form.locator('[name=presetId]').selectOption({ label: f.preset });
  if (f.category) await form.locator('[name=categoryId]').selectOption({ label: f.category });
  if (f.kind) await form.locator('[name=kind]').selectOption(f.kind);
  if (f.scope) await form.locator('[name=scope]').selectOption(f.scope);
  if (f.date) await form.locator('[name=date]').fill(f.date);
  if (f.freq) await form.locator('[name=freq]').selectOption(f.freq);
  if (f.interval) await form.locator('[name=interval]').fill(String(f.interval));
  if (f.weekdays) {
    for (const box of await form.locator('input[name=wd]').all()) {
      const want = f.weekdays.includes(Number(await box.getAttribute('value')));
      if ((await box.isChecked()) !== want) await box.locator('xpath=..').click();
    }
  }
  if (f.monthMode) await form.locator(`input[name=monthMode][value=${f.monthMode}]`).check();
  if (f.monthDay) await form.locator('[name=monthDay]').selectOption(String(f.monthDay));
  if (f.nth) await form.locator('[name=nth]').selectOption(String(f.nth));
  if (f.nthWeekday != null) await form.locator('[name=nthWeekday]').selectOption(String(f.nthWeekday));
  if (f.start) await form.locator('[name=start]').fill(f.start);
  if (f.end) await form.locator('[name=end]').fill(f.end);
  if (f.time != null) await form.locator('[name=time]').fill(f.time);
  if (f.duration) await form.locator('[name=duration]').fill(String(f.duration));
  if (f.description != null) await form.locator('[name=description]').fill(f.description);
  if (f.materials != null) await form.locator('[name=materials]').fill(f.materials);
  if (f.notes != null) await form.locator('[name=notes]').fill(f.notes);
  for (const sub of f.subtasks || []) {
    await form.getByRole('button', { name: 'Adicionar subtarefa' }).click();
    await form.locator('#rows-sub [name=subTitle]').last().fill(sub);
  }
  for (const r of f.related || []) {
    await form.getByRole('button', { name: 'Adicionar tarefa conexa' }).click();
    const row = form.locator('#rows-rel [data-row=rel]').last();
    await row.locator('[name=relText]').fill(r.text);
    if (r.target) await row.locator('[name=relTarget]').selectOption({ label: `Juntar a: ${r.target}` });
    if (r.offset != null) await row.locator('[name=relOffset]').selectOption(String(r.offset));
  }
  for (const l of f.links || []) {
    await form.getByRole('button', { name: 'Adicionar link' }).click();
    const row = form.locator('#rows-link [data-row=link]').last();
    await row.locator('[name=linkLabel]').fill(l.label);
    await row.locator('[name=linkUrl]').fill(l.url);
  }
  for (const v of f.videos || []) {
    await form.getByRole('button', { name: 'Adicionar vídeo' }).click();
    const row = form.locator('#rows-video [data-row=video]').last();
    await row.locator('[name=videoLabel]').fill(v.label);
    await row.locator('[name=videoUrl]').fill(v.url);
  }
  if (f.save !== false) {
    await form.getByRole('button', { name: 'Guardar' }).click();
    await page.locator('dialog.dialog-editor').waitFor({ state: 'detached' });
  }
}

export async function createTask(page, fields) {
  await page.locator('.sidebar .create').click();
  await fillEditor(page, fields);
}

export async function download(page, trigger) {
  const [dl] = await Promise.all([page.waitForEvent('download'), trigger()]);
  const text = await readFile(await dl.path(), 'utf8');
  return { name: dl.suggestedFilename(), text };
}

/** Titles of the calendar chips and timed events currently on screen. */
export const chipTitles = (page, scope = '#main') => page.locator(`${scope} .chip .chip-title, ${scope} .event .event-title`).allTextContents();

export const rowTitles = (page, scope = '#main') => page.locator(`${scope} .row .row-title`).allTextContents();

export const toastText = (page) => page.locator('#toast.show').textContent();
