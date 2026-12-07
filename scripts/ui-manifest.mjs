// Lists which screens each theme and each restaurant replaces (apps/web/src/ui/themes/<name>/ and ui/tenants/<slug>/),
// so the platform panel can show them without reading the web sources at run time.
//   node scripts/ui-manifest.mjs           writes apps/api/src/generated/ui-manifest.json
//   node scripts/ui-manifest.mjs --check   exits 1 if the file is out of date
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ui = join(root, 'apps/web/src/ui');
const out = join(root, 'apps/api/src/generated/ui-manifest.json');

const screensIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => /^[A-Z][A-Za-z0-9]*\.tsx$/.test(f)).map((f) => f.replace(/\.tsx$/, '')).sort() : []);
const group = (kind) => {
  const dir = join(ui, kind);
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory()).sort().map((n) => [n, screensIn(join(dir, n))]).filter(([, s]) => s.length));
};
const manifest = { themes: group('themes'), tenants: group('tenants') };
const text = JSON.stringify(manifest, null, 2) + '\n';

if (process.argv.includes('--check')) {
  const have = existsSync(out) ? readFileSync(out, 'utf8').replace(/\r\n/g, '\n') : '';
  if (have !== text) { console.error('apps/api/src/generated/ui-manifest.json is out of date. Run: node scripts/ui-manifest.mjs'); process.exit(1); }
  console.log('ui manifest is up to date');
} else {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  console.log('ui manifest written:', JSON.stringify(manifest));
}
