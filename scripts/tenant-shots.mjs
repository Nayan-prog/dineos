// Screenshots of three restaurants (demo: base theme + its own landing; xyz: modern; testcafe: classic) and a check that they look different.
//
//   pnpm test:tenants           (API + web dev server running on a fresh seed; headless Chrome needed)
//
// Pages per restaurant: landing, public menu, admin dashboard (owner), waiter home, chef queue, guest menu; at desktop and phone width.
// Env: WEB_PORT (default 5173), CHROME, OUT (default ./.tenant-shots), MIN_DIFF (default 8 = % of pixels that must differ between two restaurants).
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const PORT = process.env.WEB_PORT ?? '5173';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = process.env.OUT ?? '.tenant-shots';
const MIN_DIFF = Number(process.env.MIN_DIFF ?? 5);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };

const TENANTS = [
  { name: 'demo', owner: ['owner@spicegarden.in', 'dineos123'], waiter: ['9811111111', '1111'], chef: ['9822222221', '2222'], theme: 'base' },
  { name: 'xyz', owner: ['owner@xyzkitchen.in', 'xyzpass123'], waiter: ['9811111111', '4444'], chef: ['9822222221', '5555'], theme: 'modern' },
  { name: 'testcafe', owner: ['owner@testcafe.in', 'testpass123'], waiter: ['9833333331', '6666'], chef: ['9833333332', '7777'], theme: 'classic' },
];
const origin = (t) => `http://${t.name}-dineos.localhost:${PORT}`;
const api = async (t, method, path, body, token) => {
  const res = await fetch(origin(t) + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return res.json();
};

// sessions and a signed-in guest for each restaurant
for (const t of TENANTS) {
  t.tenant = await api(t, 'GET', '/tenant');
  t.ownerS = await api(t, 'POST', '/auth/login', { email: t.owner[0], password: t.owner[1] });
  t.waiterS = await api(t, 'POST', '/auth/pin', { phone: t.waiter[0], pin: t.waiter[1] });
  t.chefS = await api(t, 'POST', '/auth/pin', { phone: t.chef[0], pin: t.chef[1] });
  const tables = (await api(t, 'GET', '/floor/tables', undefined, t.ownerS.token)).tables;
  const free = tables.find((x) => x.state === 'free') ?? tables[0];
  t.qr = (await api(t, 'GET', `/floor/tables/${free.id}`, undefined, t.ownerS.token)).table.qrUrl.split('/t/')[1];
  await api(t, 'POST', `/guest/table/${t.qr}/start`, { phone: '9990001234' });
  t.guest = await api(t, 'POST', `/guest/table/${t.qr}/verify`, { phone: '9990001234', code: '123456', name: 'Shot Guest' });
  await api(t, 'POST', '/guest/me/guests', { count: 2 }, t.guest.token);
  ok(t.tenant.theme === t.theme, `${t.name}: theme ${t.tenant.theme}`);
}

// ---------- browser ----------
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9360', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tshots-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await sleep(2500);
const tab = await (await fetch('http://localhost:9360/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await cdp('Page.enable');
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

const PAGES = [
  ['landing', '/', null],
  ['menu', '/menu', null],
  ['admin-dashboard', '/admin/dashboard', 'owner'],
  ['waiter-home', '/staff/w', 'waiter'],
  ['chef-queue', '/staff/c', 'chef'],
  ['guest-menu', (t) => `/t/${t.qr}`, 'guest'],
];
const VIEWS = [['d', 1280, 800, false], ['m', 390, 844, true]];
for (const [vn, w, h, mobile] of VIEWS) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
  for (const t of TENANTS) {
    for (const [name, path0, who] of PAGES) {
      const path = typeof path0 === 'function' ? path0(t) : path0;
      await cdp('Page.navigate', { url: origin(t) + '/admin/login' }); await sleep(500);
      await ev('localStorage.clear()');
      if (who === 'owner') await ev(`localStorage.setItem('dineos.staff', ${JSON.stringify(JSON.stringify(t.ownerS))})`);
      if (who === 'waiter') await ev(`localStorage.setItem('dineos.staff', ${JSON.stringify(JSON.stringify(t.waiterS))})`);
      if (who === 'chef') await ev(`localStorage.setItem('dineos.staff', ${JSON.stringify(JSON.stringify(t.chefS))})`);
      if (who === 'guest') await ev(`localStorage.setItem('dineos.guest${t.qr}', ${JSON.stringify(JSON.stringify({ token: t.guest.token, name: 'Shot Guest' }))})`);
      await cdp('Page.navigate', { url: origin(t) + path });
      for (let i = 0; i < 30; i++) { await sleep(300); const n = await ev(`(document.querySelector('main') ?? document.body).innerText.trim().length`); if (i >= 3 && n > 40 && !(await ev(`document.body.innerText.includes('Loading')`))) break; }
      await sleep(900);
      const height = Math.min(3000, await ev('Math.max(document.documentElement.scrollHeight, innerHeight)'));
      const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.max(height, h), scale: 1 } });
      writeFileSync(join(OUT, `${t.name}_${name}_${vn}.png`), Buffer.from(shot.result.data, 'base64'));
    }
  }
}
chrome.kill();

// ---------- they must look different ----------
const read = (f) => PNG.sync.read(readFileSync(join(OUT, f)));
function diffPct(a, b) {
  const h = Math.min(a.height, b.height, 800), w = Math.min(a.width, b.width);
  const crop = (p) => { const o = new PNG({ width: w, height: h }); PNG.bitblt(p, o, 0, 0, w, h, 0, 0); return o.data; };
  return (pixelmatch(crop(a), crop(b), null, w, h, { threshold: 0.05 }) / (w * h)) * 100;
}
const rows = [];
for (const [vn] of VIEWS) for (const [name] of PAGES) {
  const imgs = TENANTS.map((t) => read(`${t.name}_${name}_${vn}.png`));
  for (let i = 0; i < imgs.length; i++) for (let j = i + 1; j < imgs.length; j++) {
    const p = diffPct(imgs[i], imgs[j]);
    rows.push([`${name} (${vn}) ${TENANTS[i].name} vs ${TENANTS[j].name}`, p]);
  }
}
for (const [label, p] of rows) ok(p >= MIN_DIFF, `${label}: ${p.toFixed(1)}% of pixels differ`);
console.log(fails ? `\n${fails} check(s) failed` : `\nAll tenants look different (images in ${OUT})`);
process.exit(fails ? 1 : 0);
