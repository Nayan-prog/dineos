// Stale-data walkthrough: 11 real actions, two screens open each time. After each action the second screen (and the first)
// must show the change within 2 seconds, with no reload.
//
//   pnpm test:stale          (API + web dev server running, freshly seeded; headless Chrome is needed)
//
// Env: WEB_URL (default http://localhost:5173, the demo restaurant), CHROME (path to chrome.exe), BUDGET_MS (default 2000).
// The actions are sent to the API as the person who would do them (waiter, chef, manager); the two screens are real pages in a
// real browser, so what is tested is the live event -> query invalidation -> screen path.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BUDGET = Number(process.env.BUDGET_MS ?? 2000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };

// ---------- API as people ----------
const call = async (method, path, body, token) => {
  const res = await fetch(WEB + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${json.error ?? ''}`);
  return json;
};
const login = (email, password) => call('POST', '/auth/login', { email, password });
const pin = (phone, p) => call('POST', '/auth/pin', { phone, pin: p });
const manager = await login('manager@spicegarden.in', 'dineos123');
const priya = await pin('9811111111', '1111');
const rahul = await pin('9811111112', '1111');
const ravi = await pin('9822222221', '2222');

const tables = (await call('GET', '/floor/tables', undefined, manager.token)).tables;
const t2 = tables.find((t) => t.code === 'T2'), t6 = tables.find((t) => t.code === 'T6');
const areas = await call('GET', '/floor/areas', undefined, manager.token);
const menu = (await call('GET', '/floor/menu', undefined, manager.token)).flatMap((c) => c.dishes);
const queue0 = await call('GET', '/kitchen/queue', undefined, ravi.token);
const tandoor = queue0.station.id;
const orderDish = menu.find((d) => d.name === 'Malai Tikka');          // a Tandoor dish for the order
const stockDish = menu.find((d) => d.name === 'Hara Bhara Kabab');     // a Tandoor dish to mark out of stock
const categories = await call('GET', '/manage/categories', undefined, manager.token);
const newName = 'Stale Test Dish ' + Math.random().toString(36).slice(2, 6);

// ---------- browser ----------
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9350', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'stale-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await sleep(2500);
async function openTab(session, path) {
  const tab = await (await fetch('http://localhost:9350/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? undefined : r.result?.result?.value; };
  await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: WEB + '/login' }); await sleep(600);
  // a staff sign-in, or a guest sign-in ({ guest: { qr, token, name } }, kept under the table's QR)
  if (session.guest) await ev(`localStorage.setItem('dineos.guest${session.guest.qr}', ${JSON.stringify(JSON.stringify({ token: session.guest.token, name: session.guest.name }))})`);
  else await ev(`localStorage.setItem('dineos.staff', ${JSON.stringify(JSON.stringify(session))})`);
  await cdp('Page.navigate', { url: WEB + path }); await sleep(1800);
  await ev('window.__noReload = 1');
  // the live socket must be up before we act, or the first event could be missed
  if (!session.guest) for (let i = 0; i < 20 && !(await ev(`document.body.innerText.includes('Live')`)); i++) await sleep(250);
  else await sleep(1200);   // guests have no "Live" badge: give the socket a moment to connect
  return {
    probe: (js) => ev(`(() => { const t = (document.querySelector('main') ?? document.body).innerText; const num = (re) => { const m = t.match(re); return m ? Number(m[1]) : null; }; const count = (re) => (t.match(re) ?? []).length; return ${js}; })()`),
    alive: () => ev('window.__noReload === 1'),
    close: async () => { ws.close(); await fetch('http://localhost:9350/json/close/' + tab.id).catch(() => {}); },
  };
}

/**
 * One walkthrough step. `screens`: two [session, path, probe-js, label] where the probe returns a number or string;
 * `expect(before, after)` says what the change must be. `act` is the action.
 */
async function step(n, title, screens, act) {
  const tabs = [];
  for (const [session, path] of screens) tabs.push(await openTab(session, path));
  const before = await Promise.all(tabs.map((t, i) => t.probe(screens[i][2])));
  const t0 = Date.now();
  try { await act(); } catch (e) { ok(false, `${n}. ${title}: the action failed (${e.message})`); await Promise.all(tabs.map((t) => t.close())); return; }
  const took = Array(tabs.length).fill(-1);
  while (Date.now() - t0 < BUDGET + 4000) {                      // keep watching a little past the budget to report real delays
    for (let i = 0; i < tabs.length; i++) {
      if (took[i] >= 0) continue;
      const after = await tabs[i].probe(screens[i][2]);
      if (screens[i][4](before[i], after)) took[i] = Date.now() - t0;
    }
    if (took.every((x) => x >= 0)) break;
    await sleep(100);
  }
  const reloaded = (await Promise.all(tabs.map((t) => t.alive()))).some((a) => a !== true);
  screens.forEach(([, path, , label], i) => ok(took[i] >= 0 && took[i] <= BUDGET, `${n}. ${title} -> ${label} (${path}) updated${took[i] >= 0 ? ` in ${took[i]} ms` : ' NEVER'}${took[i] > BUDGET ? ` (over ${BUDGET} ms)` : ''}`));
  ok(!reloaded, `${n}. ${title}: no screen was reloaded`);
  await Promise.all(tabs.map((t) => t.close()));
}
const up = (b, a) => b !== null && a !== null && a === b + 1;
const down = (b, a) => b !== null && a !== null && a === b - 1;
const changed = (b, a) => b !== a;

let sessionId, itemId, taskId;

// 1. place order (waiter seats guests at T2 and sends an order to the Tandoor station)
await step(1, 'place order', [
  [ravi, '/staff/c', 'num(/Waiting\\s+(\\d+)/)', 'chef queue "Waiting"', up],
  [manager, '/admin/orders', 'num(/Placed\\s+(\\d+)/)', 'manager orders "Placed"', up],
], async () => {
  sessionId = (await call('POST', '/floor/sessions', { tableId: t2.id, guestCount: 2 }, priya.token)).id;
  await call('POST', '/floor/orders', { sessionId, items: [{ dishId: orderDish.id, qty: 1, guestNo: 1 }] }, priya.token);
});

// 2. claim (the chef starts cooking it)
await step(2, 'claim', [
  [manager, '/admin/kitchen', 'num(/Cooking\\s+(\\d+)/)', 'manager kitchen display "Cooking"', up],
  [manager, '/admin/orders', 'num(/Cooking\\s+(\\d+)/)', 'manager orders "Cooking"', up],
], async () => {
  const q = await call('GET', '/kitchen/queue', undefined, ravi.token);
  itemId = q.waiting.find((i) => i.table === 'T2').id;
  await call('POST', '/kitchen/claim', { ids: [itemId] }, ravi.token);
});

// 3. ready (food ready: the table's waiter gets an alert)
await step(3, 'ready', [
  [priya, '/staff/w/alerts', 'num(/Needs someone\\s+(\\d+)/)', 'waiter alerts "Needs someone"', up],
  [manager, '/admin/orders', 'num(/Ready\\s+(\\d+)/)', 'manager orders "Ready"', up],
], async () => { await call('POST', `/kitchen/items/${itemId}/ready`, {}, ravi.token); });

// 4. serve (the waiter serves it)
await step(4, 'serve', [
  [manager, '/admin/dashboard', 'num(/Served\\s+(\\d+)/)', 'manager dashboard "Served"', up],
  [manager, '/admin/orders', 'num(/Served\\s+(\\d+)/)', 'manager orders "Served"', up],
], async () => { await call('POST', `/floor/items/${itemId}/served`, {}, priya.token); });

// 5. take alert (Rahul takes the guest call that was passed on to the area)
const rahulTasks = await call('GET', '/team/tasks', undefined, rahul.token);
taskId = rahulTasks.tasks.find((t) => t.table === 'T9' && t.kind === 'call' && t.status === 'open')?.id;
await step(5, 'take alert', [
  [priya, '/staff/w/alerts', 'count(/On it/g)', 'other waiter alerts ("On it" buttons)', down],
  [manager, '/admin/notifications', 'count(/T9 · /g)', 'manager notifications (T9 call)', down],
], async () => { await call('POST', `/team/tasks/${taskId}/take`, {}, rahul.token); });

// 6. break (a chef goes on break)
await step(6, 'break', [
  [manager, '/admin/shifts', 'count(/On break/g)', 'manager shifts "On break"', up],
  [ravi, '/staff/c', String.raw`(t.match(/(On duty|On break)\s+Ravi Kumar/) ?? [])[1] ?? ''`, 'chef own header', changed],
], async () => { await call('PATCH', `/team/staff/${ravi.staff.id}`, { onBreak: true }, ravi.token); });
await call('PATCH', `/team/staff/${ravi.staff.id}`, { onBreak: false }, ravi.token);   // back on duty for the rest of the run
await sleep(500);

// 7. toggle stock (a dish goes out of stock)
await step(7, 'toggle stock', [
  [manager, '/admin/menu', 'num(/(\\d+) out of stock/)', 'manager menu "out of stock"', up],
  [ravi, '/staff/c/stock', `(t.match(/${stockDish.name}\\s+(\\S+ ?\\S*)/) ?? [])[1] ?? ''`, 'chef stock screen', changed],
], async () => { await call('PATCH', `/kitchen/dishes/${stockDish.id}/stock`, { available: false }, ravi.token); });
await call('PATCH', `/kitchen/dishes/${stockDish.id}/stock`, { available: true }, ravi.token);
await sleep(500);

// 8. add dish (the manager adds a dish to the menu)
await step(8, 'add dish', [
  [manager, '/admin/menu', `t.includes(${JSON.stringify(newName)})`, 'manager menu', changed],
  [priya, '/staff/w/take-order', `t.includes(${JSON.stringify(newName)})`, 'waiter take-order menu', changed],
], async () => { await call('POST', '/manage/dishes', { categoryId: categories[0].id, stationId: tandoor, name: newName, price: 15000, veg: true, prepMinutes: 10 }, manager.token); });

// 9. close bill (the waiter takes payment for T2)
await step(9, 'close bill', [
  [manager, '/admin/billing', 'num(/(\\d+) bills today/)', 'manager billing "bills today"', up],
  [manager, '/admin/tables', 'num(/Free tables\\s+(\\d+)/)', 'manager tables "Free tables"', up],
], async () => { await call('POST', `/floor/sessions/${sessionId}/pay`, { method: 'cash' }, priya.token); });

// 10. move table (T6 moves to another area and gets more seats)
const other = areas.find((a) => a.id !== t6.areaId) ?? areas[0];
await step(10, 'move table', [
  [manager, '/admin/tables', 'num(/T6\\s+Free\\s+(\\d+) seats/)', 'manager tables (T6 seats)', changed],
  [priya, '/staff/w/tables', 'num(/T6\\s+Free\\s+(\\d+) seats/)', 'waiter tables (T6 seats)', changed],
], async () => { await call('PATCH', `/floor/tables/${t6.id}`, { areaId: other.id, seats: 9 }, manager.token); });

// 11. a guest's menu hears about stock changes (guest room per restaurant)
{
  const free = tables.find((x) => x.state === 'free' && x.id !== t2.id && x.id !== t6.id);
  const qrT = (await call('GET', `/floor/tables/${free.id}`, undefined, manager.token)).table.qrUrl.split('/t/')[1];
  await call('POST', `/guest/table/${qrT}/start`, { phone: '9990004444' });
  const gv = await call('POST', `/guest/table/${qrT}/verify`, { phone: '9990004444', code: '123456', name: 'Stale Guest' });
  await call('POST', '/guest/me/guests', { count: 2 }, gv.token);
  const guestDish = menu.find((d) => d.name === 'Seekh Kabab');
  await step(11, 'guest sees stock change', [
    [{ guest: { qr: qrT, token: gv.token, name: 'Stale Guest' } }, `/t/${qrT}`, 'count(/Sold out/g)', 'guest menu "Sold out"', up],
    [ravi, '/staff/c/stock', `(t.match(/${guestDish.name}\\s+(\\S+ ?\\S*)/) ?? [])[1] ?? ''`, 'chef stock screen', changed],
  ], async () => { await call('PATCH', `/kitchen/dishes/${guestDish.id}/stock`, { available: false }, ravi.token); });
  await call('PATCH', `/kitchen/dishes/${guestDish.id}/stock`, { available: true }, ravi.token);
}

console.log(fails ? `\n${fails} check(s) failed` : '\nAll stale-data checks passed');
chrome.kill(); process.exit(fails ? 1 : 0);
