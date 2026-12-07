// The same actions on three restaurants with three different UIs (base, modern, classic) must behave identically:
// place order -> kitchen (Start, Ready on the chef's screen) -> waiter's alert -> serve -> bill -> paid.
//
//   pnpm test:parity          (API + web dev server running on a fresh seed; headless Chrome needed)
//
// The chef and waiter screens are driven in the browser; the order, serve and payment go through the API as the waiter.
// For each restaurant a short "transcript" of what happened is recorded, and the three transcripts must be equal.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = process.env.WEB_PORT ?? '5173';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };

const TENANTS = [
  { name: 'demo', waiter: ['9811111111', '1111'], chef: ['9822222221', '2222'] },
  { name: 'xyz', waiter: ['9811111111', '4444'], chef: ['9822222221', '5555'] },
  { name: 'testcafe', waiter: ['9833333331', '6666'], chef: ['9833333332', '7777'] },
];
const origin = (t) => `http://${t.name}-dineos.localhost:${PORT}`;
const api = async (t, method, path, body, token) => {
  const res = await fetch(origin(t) + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${t.name}: ${method} ${path} -> ${res.status} ${json.error ?? ''}`);
  return json;
};

const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9361', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'parity-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await sleep(2500);
async function openTab(t, path, session) {
  const tab = await (await fetch('http://localhost:9361/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? undefined : r.result?.result?.value; };
  await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: origin(t) + '/admin/login' }); await sleep(600);
  await ev(`localStorage.setItem('dineos.staff', ${JSON.stringify(JSON.stringify(session))})`);
  await cdp('Page.navigate', { url: origin(t) + path }); await sleep(1800);
  for (let i = 0; i < 20 && !(await ev(`document.body.innerText.includes('Live')`)); i++) await sleep(250);
  const text = () => ev(`document.querySelector('main')?.innerText ?? ''`);
  return {
    text,
    until: async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn(await text())) return true; await sleep(200); } return false; },
    clickRow: (rowText, button) => ev(`(() => { const need = ${JSON.stringify([].concat(rowText))}; const rows = [...document.querySelectorAll('main *')].filter((e) => e.children.length >= 2 && need.every((n) => e.innerText.includes(n)) && [...e.querySelectorAll('button')].some((b) => b.innerText.trim() === ${JSON.stringify(button)})); const row = rows.sort((a, b) => a.innerText.length - b.innerText.length)[0]; const b = row && [...row.querySelectorAll('button')].find((x) => x.innerText.trim() === ${JSON.stringify(button)}); if (!b) return false; b.click(); return true; })()`),
    close: async () => { ws.close(); await fetch('http://localhost:9361/json/close/' + tab.id).catch(() => {}); },
  };
}

const transcripts = {};
for (const t of TENANTS) {
  const log = [];
  try {
  const waiter = await api(t, 'POST', '/auth/pin', { phone: t.waiter[0], pin: t.waiter[1] });
  const chef = await api(t, 'POST', '/auth/pin', { phone: t.chef[0], pin: t.chef[1] });
  const q0 = await api(t, 'GET', '/kitchen/queue', undefined, chef.token);
  const menu = (await api(t, 'GET', '/floor/menu', undefined, waiter.token)).flatMap((c) => c.dishes);
  const dish = menu.find((d) => d.stationId === q0.station.id && d.available);
  const table = (await api(t, 'GET', '/floor/tables', undefined, waiter.token)).tables.find((x) => x.state === 'free');
  const chefTab = await openTab(t, '/staff/c', chef);
  const waiterTab = await openTab(t, '/staff/w/alerts', waiter);

  // 1. place order
  const ses = await api(t, 'POST', '/floor/sessions', { tableId: table.id, guestCount: 2 }, waiter.token);
  await api(t, 'POST', '/floor/orders', { sessionId: ses.id, items: [{ dishId: dish.id, qty: 2, guestNo: 1 }] }, waiter.token);
  log.push('order placed');
  // 2. kitchen: it shows on the chef's screen, Start, Ready (real clicks)
  log.push(`chef sees it: ${await chefTab.until((s) => s.includes(table.code) && s.includes(dish.name))}`);
  log.push(`Start clicked: ${await chefTab.clickRow([table.code, dish.name], 'Start')}`);
  let readyClicked = false; for (let i = 0; i < 25 && !readyClicked; i++) { readyClicked = await chefTab.clickRow([table.code, dish.name], 'Ready'); if (!readyClicked) await sleep(200); }
  log.push(`Ready clicked: ${readyClicked}`);
  let item; for (let i = 0; i < 30; i++) { item = (await api(t, 'GET', `/floor/tables/${table.id}`, undefined, waiter.token)).items.find((x) => x.name === dish.name); if (item.status === 'ready') break; await sleep(200); }
  log.push(`item is ${item.status} after Ready`);
  // 3. the waiter's alert
  log.push(`waiter alert "Food ready": ${await waiterTab.until((s) => s.includes(table.code) && /food ready/i.test(s))}`);
  // 4. serve, 5. bill and pay
  await api(t, 'POST', `/floor/items/${item.id}/served`, {}, waiter.token);
  const served = (await api(t, 'GET', `/floor/tables/${table.id}`, undefined, waiter.token)).items.find((i) => i.id === item.id);
  log.push(`item is ${served.status} after serve`);
  const bill = await api(t, 'GET', `/floor/sessions/${ses.id}/bill`, undefined, waiter.token);
  log.push(`bill: subtotal = 2 x price ${bill.subtotal === dish.price * 2}, total = subtotal + tax ${bill.total === bill.subtotal + bill.tax}`);
  const pay = await api(t, 'POST', `/floor/sessions/${ses.id}/pay`, { method: 'cash' }, waiter.token);
  log.push(`paid: ${!!pay}`);
  const after = (await api(t, 'GET', '/floor/tables', undefined, waiter.token)).tables.find((x) => x.id === table.id);
  log.push(`table is ${after.state} after payment`);
  transcripts[t.name] = log;
  await chefTab.close(); await waiterTab.close();
  } catch (e) { log.push('FAILED: ' + e.message); transcripts[t.name] = log; fails++; console.log(t.name, JSON.stringify(log, null, 1)); continue; }
  ok(log.every((l) => !l.endsWith(': false')), `${t.name}: every step worked (${log.length} steps)`);
}
chrome.kill();
const base = JSON.stringify(transcripts.demo);
for (const t of TENANTS.slice(1)) ok(JSON.stringify(transcripts[t.name]) === base, `${t.name} behaved exactly like demo`);
if (fails) console.log(JSON.stringify(transcripts, null, 2));
console.log(fails ? `\n${fails} check(s) failed` : '\nAll three restaurants behave identically');
process.exit(fails ? 1 : 0);
