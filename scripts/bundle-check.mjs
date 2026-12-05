// A restaurant's pages must not download another restaurant's (or another theme's) screen files.
//
//   pnpm --filter @dineos/web build && pnpm test:bundle     (API running on a fresh seed; headless Chrome needed)
//
// Serves the production build with `vite preview` and opens each restaurant, watching which script files the browser requests.
// Screen files are named by vite.config.ts: ui-tenant-<slug>-<Screen>, ui-theme-<theme>-<Screen>, ui-base-<Screen>.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PREVIEW = 4173;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };

// 0. the build must contain separate files for tenant and theme screens
const dist = join('apps', 'web', 'dist', 'assets');
if (!existsSync(dist)) { console.error('Build first: pnpm --filter @dineos/web build'); process.exit(1); }
const files = readdirSync(dist).filter((f) => f.endsWith('.js'));
ok(files.some((f) => f.startsWith('ui-tenant-demo-Landing-')), 'build: the demo restaurant\'s own landing screen is a separate file');
ok(files.some((f) => f.startsWith('ui-theme-modern-AdminLayout-')) && files.some((f) => f.startsWith('ui-theme-classic-PublicMenu-')), 'build: each theme\'s screens are separate files');
ok(files.some((f) => f.startsWith('ui-base-Landing-')), 'build: base screens are separate files too');

// 1. serve the build
const preview = spawn('pnpm', ['--filter', '@dineos/web', 'exec', 'vite', 'preview', '--port', String(PREVIEW), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, API_PROXY: process.env.API_PROXY ?? 'http://localhost:4000' } });
for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://localhost:${PREVIEW}/`)).ok) break; } catch { /* not up yet */ } await sleep(500); }
const api = async (host, method, path, body, token) => (await fetch(`http://${host}:${PREVIEW}/api${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })).json();

const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9362', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'bundle-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await sleep(2500);
async function scripts(url, session) {
  const tab = await (await fetch('http://localhost:9362/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const seen = new Set();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Network.requestWillBeSent') { const u = d.params.request.url; if (/\.js(\?|$)/.test(u)) seen.add(u.split('/').pop().replace(/\?.*$/, '')); } };
  const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await cdp('Network.enable'); await cdp('Page.enable');
  const origin = new URL(url).origin;
  if (session) { await cdp('Page.navigate', { url: origin + '/admin/login' }); await sleep(800); await cdp('Runtime.evaluate', { expression: `localStorage.setItem('dineos.staff', ${JSON.stringify(JSON.stringify(session))})` }); }
  await cdp('Page.navigate', { url }); await sleep(2800);
  ws.close(); await fetch('http://localhost:9362/json/close/' + tab.id).catch(() => {});
  return [...seen];
}
const has = (list, prefix) => list.some((f) => f.startsWith(prefix));
const slugOf = (f) => (f.match(/^ui-tenant-([^-]+)-/) ?? [])[1];

const CASES = [
  { name: 'demo', host: 'demo-dineos.localhost', owner: ['owner@spicegarden.in', 'dineos123'], own: 'ui-tenant-demo-Landing-', notWanted: ['ui-theme-'], tenants: ['demo'] /* its own landing reuses the base landing sections, so ui-base-Landing is expected */ },
  { name: 'xyz', host: 'xyz-dineos.localhost', owner: ['owner@xyzkitchen.in', 'xyzpass123'], own: 'ui-theme-modern-Landing-', notWanted: ['ui-theme-classic-', 'ui-tenant-', 'ui-base-Landing-'], tenants: [] },
  { name: 'testcafe', host: 'testcafe-dineos.localhost', owner: ['owner@testcafe.in', 'testpass123'], own: 'ui-theme-classic-Landing-', notWanted: ['ui-theme-modern-', 'ui-tenant-', 'ui-base-Landing-'], tenants: [] },
];
for (const c of CASES) {
  const landing = await scripts(`http://${c.host}:${PREVIEW}/`);
  ok(has(landing, c.own), `${c.name}: landing loads ${c.own}*`);
  for (const bad of c.notWanted) ok(!has(landing, bad), `${c.name}: landing does not load ${bad}*`);
  ok(landing.filter((f) => f.startsWith('ui-tenant-')).every((f) => c.tenants.includes(slugOf(f))), `${c.name}: no other restaurant's screens downloaded`);
  {
    const session = await api(c.host, 'POST', '/auth/login', { email: c.owner[0], password: c.owner[1] });
    const admin = await scripts(`http://${c.host}:${PREVIEW}/admin/dashboard`, session);
    ok(c.name === 'xyz' ? has(admin, 'ui-theme-modern-AdminLayout-') && has(admin, 'ui-theme-modern-AdminDashboard-') : !has(admin, 'ui-theme-modern-AdminLayout-') && !has(admin, 'ui-tenant-'), `${c.name}: admin dashboard loads ${c.name === 'xyz' ? 'the modern layout and dashboard' : 'the base layout (no modern or tenant files)'}`);
  }
}
chrome.kill(); preview.kill();
try { spawn('powershell', ['-NoProfile', '-Command', `Get-NetTCPConnection -LocalPort ${PREVIEW} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`], { stdio: 'ignore' }); } catch { /* best effort */ }
console.log(fails ? `\n${fails} check(s) failed` : '\nNo restaurant downloads another restaurant\'s screen files');
process.exit(fails ? 1 : 0);
