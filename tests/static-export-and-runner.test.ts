import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { cn } from '@/lib/utils';
// @ts-expect-error ESM script without declaration file
import { checkStaticExport, productRoutes } from '../scripts/check-static-export.mjs';
// @ts-expect-error ESM script without declaration file
import { discoverTestFiles } from '../scripts/run-tests.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Node test runner resolves @/ alias without explicit .ts extension and discovers tests deterministically', () => {
  assert.equal(cn('px-2', false && 'hidden', 'py-1'), 'px-2 py-1');
  const discovered = discoverTestFiles(projectRoot);
  const sorted = [...discovered].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(discovered, sorted);
  assert.ok(discovered.includes('tests/static-export-and-runner.test.ts'));
  assert.ok(discovered.includes('tests/client-boundary.test.mjs'));
  assert.ok(discovered.includes('tests/errors.test.ts'));
  assert.ok(discovered.includes('tests/http-pagination.test.ts'));
  assert.ok(discovered.includes('tests/session-draft-storage.test.ts'));
  assert.ok(discovered.length >= 56);
});

test('static export check covers the 22 product pages in src/app', () => {
  const appRoutes = fs
    .readdirSync(path.join(projectRoot, 'src', 'app'), { encoding: 'utf8', recursive: true })
    .filter((file) => path.basename(file) === 'page.tsx')
    .map((file) => `/${file.split(path.sep).slice(0, -1).join('/')}`);
  assert.equal(productRoutes.length, 22);
  assert.deepEqual([...productRoutes].sort(), appRoutes.sort());
});

test('checkStaticExport validates all 22 routes in a fixture and fails deterministically when any route is missing', async (t) => {
  const tempOut = await mkdtemp(path.join(os.tmpdir(), 'aja-out-fixture-'));
  t.after(async () => {
    await rm(tempOut, { recursive: true, force: true });
  });

  for (const route of productRoutes) {
    const file =
      route === '/'
        ? path.join(tempOut, 'index.html')
        : path.join(tempOut, `${route.replace(/^\/+/, '')}.html`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, '<!doctype html><html><body>ok</body></html>', 'utf8');
  }

  const ok = await checkStaticExport({ outDir: tempOut });
  assert.equal(ok.routes.length, 22);

  await rm(path.join(tempOut, 'disciplinas', 'detalhes.html'));
  await assert.rejects(() => checkStaticExport({ outDir: tempOut }), /\/disciplinas\/detalhes/);
});

test('checkStaticExport passes on the real out/ directory when built', async () => {
  const outDir = path.join(projectRoot, 'out');
  if (!fs.existsSync(outDir)) return;
  const result = await checkStaticExport({ outDir });
  assert.equal(result.routes.length, 22);
});
