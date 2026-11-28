import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SKIP = new Set(['node_modules', '.git', '.claude', 'package-lock.json']);

async function walk(dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else out.push(p);
  }
  return out;
}

test('a aplicação não depende de recursos externos', async () => {
  const files = (await walk(ROOT)).filter((f) => /\.(html|css)$/.test(f));
  for (const f of files) {
    const text = await readFile(f, 'utf8');
    const external = text.match(/(?:src|href)=["']https?:\/\/[^"']+|@import\s+url\(["']?https?:|url\(["']?https?:/g) || [];
    assert.deepEqual(external, [], `${relative(ROOT, f)} carrega recursos externos`);
  }
});

test('todos os módulos importados existem', async () => {
  const files = (await walk(join(ROOT, 'js'))).filter((f) => f.endsWith('.js'));
  for (const f of files) {
    const text = await readFile(f, 'utf8');
    for (const m of text.matchAll(/from\s+'(\.[^']+)'/g)) {
      const target = join(f, '..', m[1]);
      await assert.doesNotReject(readFile(target), `${relative(ROOT, f)} importa ${m[1]}`);
    }
  }
});

test('o index.html referencia ficheiros que existem', async () => {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#][^"]*)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 4);
  for (const r of refs) await assert.doesNotReject(readFile(join(ROOT, r)), `falta ${r}`);
});
