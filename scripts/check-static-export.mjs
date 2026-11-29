import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const productRoutes = [
  '/login',
  '/cadastro',
  '/recuperar-senha',
  '/perfil',
  '/usuarios',
  '/turmas',
  '/alunos',
  '/alunos/perfil',
  '/disciplinas',
  '/disciplinas/detalhes',
  '/materiais',
  '/questoes',
  '/questionarios',
  '/questionarios/criar',
  '/questionarios/responder',
  '/questionarios/resultado',
  '/avisos',
  '/calendario',
  '/forum',
  '/forum/topico',
  '/frequencia',
  '/'
];

const forbidden = [
  '@aja.local.test',
  'AjaLocal-',
  'Aja@2026',
  'Adriana Gestão',
  'teacher-unassigned',
  'student-pending',
  'server/seed.mjs',
  'seed.json',
  'useDemoState',
  'useMockQuery',
  'mockRequest',
  'aja-digital-demo-v1'
];

async function filesIn(directory) {
  const entries = await fsp.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? filesIn(target) : [target];
    })
  );
  return nested.flat();
}

function exportedCandidates(outDir, route) {
  if (route === '/') return [path.join(outDir, 'index.html')];
  const relative = route.replace(/^\/+/, '');
  return [path.join(outDir, `${relative}.html`), path.join(outDir, relative, 'index.html')];
}

export async function checkStaticExport({
  root = defaultRoot,
  outDir = path.join(root, 'out')
} = {}) {
  assert.ok(await fsp.stat(outDir).catch(() => null), 'run npm run build before checking out/');

  const missingRoutes = [];
  for (const route of productRoutes) {
    const exists = exportedCandidates(outDir, route).some(
      (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()
    );
    if (!exists) missingRoutes.push(route);
  }
  assert.deepEqual(
    missingRoutes,
    [],
    `páginas ausentes no export estático: ${missingRoutes.join(', ')}`
  );

  const files = await filesIn(outDir);
  const findings = [];
  for (const file of files) {
    const contents = await fsp.readFile(file);
    if (contents.includes(0)) continue;
    const text = contents.toString('utf8');
    for (const marker of forbidden) {
      if (text.includes(marker))
        findings.push(`${path.relative(outDir, file)} contains a private seed/runtime marker`);
    }
  }
  assert.deepEqual(findings, [], 'private fixture content must stay out of the static export');
  return { fileCount: files.length, routes: productRoutes };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const { fileCount, routes } = await checkStaticExport();
  process.stdout.write(
    `Static export boundary: ${fileCount} files scanned, ${routes.length} routes verified; no private seed/credential markers found.\n`
  );
}
