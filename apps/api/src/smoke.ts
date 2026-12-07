/**
 * End-to-end check against a running API and a freshly seeded database (restaurants "demo" and "xyz").
 * Run: pnpm --filter @dineos/api test:flow
 * Every request carries a Host header: the API finds the restaurant from it. The server under test needs
 * TENANT_SUFFIX=-dineos.localhost and a short TENANT_CACHE_MS (e.g. 300) so status / feature changes show up quickly.
 * Demo mode: give the API and this script the same DEMO_SLUGS (e.g. DEMO_SLUGS=demo,testcafe) and PLATFORM_DEMO_EMAIL / PLATFORM_DEMO_PASSWORD;
 * both read ../../.env. The demo-off checks start a second API on OFF_API_PORT (default 4199) with DEMO_SLUGS empty, against the same database.
 */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { sql } from './db/client.js';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { platform as platformRoutes, READ_ONLY } from './routes/platform.js';
import { purgeDemoRequests } from './lib/demo.js';
import { upsertDemoViewer } from './db/demo-viewer.js';

const API = process.env.API_URL ?? 'http://localhost:4000/api';
const SUFFIX = process.env.TENANT_SUFFIX ?? '-dineos.localhost';
const DEMO = 'demo' + SUFFIX, XYZ = 'xyz' + SUFFIX;
const PRODUCT = process.env.PRODUCT_HOST ?? 'dineos.localhost', PLATFORM = process.env.PLATFORM_HOST ?? 'platform-dineos.localhost';
const DEMO_SLUGS = (process.env.DEMO_SLUGS ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
const CACHE_WAIT = Number(process.env.TENANT_CACHE_MS ?? 60000) + 250;
let failures = 0;
const ok = (cond: unknown, msg: string) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failures++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** one request; `host` is the restaurant address the browser would be on (default: demo) */
function call(method: string, path: string, body?: unknown, token?: string, host = DEMO, extra: Record<string, string> = {}): Promise<any> {
  return callTo(API, method, path, body, token, host, extra);
}
/** the same, against another API (the demo-off server) */
function callTo(base: string, method: string, path: string, body?: unknown, token?: string, host = DEMO, extra: Record<string, string> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request(base + path, { method, headers: { host, ...extra, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(data ? { 'content-length': Buffer.byteLength(data) } : {}) } }, (res) => {
      let buf = ''; res.on('data', (d) => (buf += d)); res.on('end', () => {
        let json: any = {}; try { json = JSON.parse(buf); } catch { /* not json */ }
        resolve((Array.isArray(json) ? Object.assign(json, { status: res.statusCode }) : { status: res.statusCode, ...json }) as any);
      });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}
const onXyz = (method: string, path: string, body?: unknown, token?: string) => call(method, path, body, token, XYZ);

/** open /ws on a given host and report how the server closed it (null = still open after 700 ms) */
function wsCloseCode(token: string, host: string): Promise<number | null> {
  return new Promise((resolve) => {
    const u = new URL(API.replace(/\/api$/, '') + '/ws?token=' + encodeURIComponent(token));
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers: { host, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64') } });
    const done = (v: number | null, sock?: any) => { sock?.destroy(); resolve(v); };
    req.on('upgrade', (_res, sock) => {
      const t = setTimeout(() => done(null, sock), 700);
      sock.on('data', (b: Buffer) => { if ((b[0] & 0x0f) === 8 && b.length >= 4) { clearTimeout(t); done((b[2] << 8) | b[3], sock); } });
      sock.on('error', () => { clearTimeout(t); done(-1, sock); });
    });
    req.on('response', () => resolve(-2)); req.on('error', () => resolve(-1)); req.end();
  });
}

const owner = (await call('POST', '/auth/login', { email: 'owner@spicegarden.in', password: 'dineos123' })).token;
const admin = (await call('POST', '/auth/login', { email: 'admin@spicegarden.in', password: 'dineos123' })).token;
const priya = (await call('POST', '/auth/pin', { phone: '9811111111', pin: '1111' })).token;
const rahul = (await call('POST', '/auth/pin', { phone: '9811111112', pin: '1111' })).token;
const ravi = (await call('POST', '/auth/pin', { phone: '9822222221', pin: '2222' })).token;
const imran = (await call('POST', '/auth/pin', { phone: '9822222222', pin: '2222' })).token;
ok(owner && admin && priya && ravi && imran, 'everyone can sign in');
ok((await call('POST', '/auth/pin', { phone: '9811111111', pin: '9999' })).status === 400, 'wrong PIN is refused');

const dash = await call('GET', '/manage/dashboard', undefined, owner);
ok(typeof dash.kpis?.revenue === 'number', 'owner sees revenue');
const adash = await call('GET', '/manage/dashboard', undefined, admin);
ok(adash.kpis && !('revenue' in adash.kpis), 'admin does not see revenue');
ok((await call('GET', '/manage/dashboard', undefined, priya)).status === 403, 'waiter cannot open the manager dashboard');

const tables = await call('GET', '/floor/tables', undefined, priya);
ok(tables.tables.every((t: any) => t.waiter === 'Priya Sharma'), 'waiter sees only her own tables');
const t2 = tables.tables.find((t: any) => t.code === 'T2');
ok((await call('POST', '/floor/sessions', { tableId: t2.id, guestCount: 2 }, rahul)).status === 403, "a waiter cannot open another waiter's table");
const ses = await call('POST', '/floor/sessions', { tableId: t2.id, guestCount: 2 }, priya);
ok(ses.id, 'waiter seats 2 guests at T2');

const menu = await call('GET', '/floor/menu', undefined, priya);
const all = menu.flatMap((c: any) => c.dishes);
const naan = all.find((d: any) => d.name === 'Butter Naan');
const tikka = all.find((d: any) => d.name === 'Paneer Tikka');
const curry = all.find((d: any) => d.name === 'Dal Makhani');
const order = await call('POST', '/floor/orders', { sessionId: ses.id, items: [
  { dishId: tikka.id, qty: 1, guestNo: 1, spice: 'Medium', options: ['No onion'], note: 'less oil' },
  { dishId: naan.id, qty: 2, guestNo: 0 }, { dishId: curry.id, qty: 1, guestNo: 2 },
] }, priya);
ok(order.items === 3, 'take order: 3 dishes, per guest, with spice and note');
ok((await call('POST', '/floor/orders', { sessionId: ses.id, items: [{ dishId: naan.id, qty: 1, guestNo: 5 }] }, priya)).status === 400, 'guest number above the guest count is refused');

const q = await call('GET', '/kitchen/queue', undefined, ravi);
ok(q.station.name === 'Tandoor' && q.waiting.some((i: any) => i.table === 'T2'), 'tandoor chef sees T2 dishes in the shared queue');
ok(!q.waiting.some((i: any) => i.name === 'Dal Makhani'), 'curry dish is not in the tandoor queue');
ok(q.waiting.every((i: any) => !('unitPrice' in i)), 'chef never sees prices');
const tikkaItem = q.waiting.find((i: any) => i.table === 'T2' && i.name === 'Paneer Tikka');

// two chefs tap Start on the same dish at the same moment
const [a, b] = await Promise.all([call('POST', '/kitchen/claim', { ids: [tikkaItem.id] }, ravi), call('POST', '/kitchen/claim', { ids: [tikkaItem.id] }, imran)]);
ok([a.status, b.status].sort().join() === '200,409', 'same dish claimed by two chefs at once: exactly one wins');
const winner = a.status === 200 ? ravi : imran;
const loser = a.status === 200 ? imran : ravi;
ok((await call('POST', `/kitchen/items/${tikkaItem.id}/ready`, undefined, loser)).status === 403, 'another chef cannot mark my dish ready');

// limit: Ravi may cook 4 at once
const q2 = await call('GET', '/kitchen/queue', undefined, ravi);
const free = q2.waiting.map((i: any) => i.id);
const meNow = q2.chefs.find((x: any) => x.id === q2.me.id).cooking;
const tooMany = free.slice(0, q2.me.maxParallel - meNow + 1);
ok(tooMany.length <= q2.me.maxParallel - meNow || (await call('POST', '/kitchen/claim', { ids: tooMany }, ravi)).status === 409, 'chef cannot go over the limit');

ok((await call('POST', `/kitchen/items/${tikkaItem.id}/ready`, undefined, winner)).status === 200, 'chef marks the dish ready');
const tasks = await call('GET', '/team/tasks', undefined, priya);
const food = tasks.tasks.find((t: any) => t.table === 'T2' && t.kind === 'food_ready' && t.status === 'open');
ok(food && food.ownTable, "food ready alert goes to the table's waiter");
const rt = await call('GET', '/team/tasks', undefined, rahul);
ok(!rt.tasks.some((t: any) => t.id === food.id), 'other waiters do not see it before the hand-off');

// guest flow
const tbl = await call('GET', `/floor/tables/${t2.id}`, undefined, owner);
const qr = tbl.table.qrToken;
ok(tbl.table.qrUrl.endsWith(qr), 'table dashboard has its QR link');
const start = await call('POST', `/guest/table/${qr}/start`, { phone: '9998887776' });
ok(start.sent, 'guest gets a sign-in code');
ok((await call('POST', `/guest/table/${qr}/verify`, { phone: '9998887776', code: '000000' })).status === 400, 'wrong code is refused');
const g = await call('POST', `/guest/table/${qr}/verify`, { phone: '9998887776', code: start.devCode, name: 'Sneha' });
ok(g.token && g.sessionId === ses.id, 'guest joins the open table session');
const gOrder = await call('POST', '/guest/me/orders', { items: [{ dishId: naan.id, qty: 1 }] }, g.token);
ok(gOrder.orderId, 'guest orders from the menu');
const track = await call('GET', '/guest/me/session', undefined, g.token);
const mine = track.items.at(-1);
ok((await call('PATCH', `/guest/me/items/${mine.id}`, { qty: 2 }, g.token)).qty === 2, 'guest can change a waiting dish');
const cooking = track.items.find((i: any) => i.status === 'ready');
ok((await call('DELETE', `/guest/me/items/${cooking.id}`, undefined, g.token)).status === 409, 'guest cannot cancel a dish the kitchen started');
ok((await call('DELETE', `/guest/me/items/${mine.id}`, undefined, g.token)).ok, 'guest can cancel a waiting dish');
ok((await call('POST', '/guest/me/call', { note: 'Water please' }, g.token)).ok, 'guest calls the waiter');

// take and finish the food alert
ok((await call('POST', `/team/tasks/${food.id}/take`, undefined, priya)).takenBy, 'waiter taps On it');
ok((await call('POST', `/team/tasks/${food.id}/take`, undefined, rahul)).status === 409, 'second person gets "someone is already on it"');
ok((await call('POST', `/team/tasks/${food.id}/done`, undefined, priya)).doneAt, 'waiter marks it done (dish becomes served)');

// bill
ok((await call('POST', '/guest/me/bill', { method: 'upi' }, g.token)).ok, 'guest asks for the bill');
const bill = await call('GET', `/floor/sessions/${ses.id}/bill`, undefined, priya);
ok(bill.total > 0 && bill.lines.length >= 2, 'waiter sees the bill');
ok((await call('GET', `/floor/sessions/${ses.id}/bill`, undefined, admin)).status === 403, 'admin cannot see bills');
const pay = await call('POST', `/floor/sessions/${ses.id}/pay`, { method: 'upi' }, priya);
ok(pay.status === 409 || pay.total > 0, 'pay refuses while dishes cook, or closes the table');

// ---------------- many restaurants, one database: demo and xyz must not see each other ----------------
console.log('\n— restaurant isolation —');
const xOwner = (await onXyz('POST', '/auth/login', { email: 'owner@xyzkitchen.in', password: 'xyzpass123' })).token;
const xWaiterLogin = await onXyz('POST', '/auth/pin', { phone: '9811111111', pin: '4444' });
const xWaiter = xWaiterLogin.token;
ok(xOwner && xWaiter, 'xyz staff sign in on the xyz address');
const dTables = await call('GET', '/floor/tables', undefined, owner);
const xTablesList = await onXyz('GET', '/floor/tables', undefined, xOwner);
ok(dTables.tables.length === 26 && xTablesList.tables.length === 6 && xTablesList.tables.every((t: any) => /^X\d/.test(t.code)), 'each address shows only its own tables (26 demo, 6 xyz)');
const me1 = await call('GET', '/auth/me', undefined, owner);
const me2 = await onXyz('GET', '/auth/me', undefined, xOwner);
ok(me1.restaurant.slug === 'demo' && me2.restaurant.slug === 'xyz', '/auth/me returns the restaurant slug');
ok((await call('POST', '/auth/pin', { phone: '9811111111', pin: '1111' })).staff?.name === 'Priya Sharma' && (await onXyz('POST', '/auth/pin', { phone: '9811111111', pin: '4444' })).staff?.name === 'Dev Patel', 'the same phone number belongs to a different waiter in each restaurant');

// a demo token and demo logins do not work on the xyz address
const cross = await onXyz('GET', '/floor/tables', undefined, owner);
ok(cross.status === 403 && cross.error === 'Wrong restaurant', 'demo staff token on the xyz address -> 403 Wrong restaurant');
const crossW = await onXyz('GET', '/team/tasks', undefined, priya);
ok(crossW.status === 403, 'demo waiter token on the xyz address -> 403');
const crossBack = await call('GET', '/floor/tables', undefined, xOwner);
ok(crossBack.status === 403, 'xyz token on the demo address -> 403');
const loginEmail = await onXyz('POST', '/auth/login', { email: 'owner@spicegarden.in', password: 'dineos123' });
ok(loginEmail.status === 400 && !loginEmail.token, 'demo email login on the xyz address fails');
const loginPin = await onXyz('POST', '/auth/pin', { phone: '9822222222', pin: '2222' });
ok(loginPin.status === 400 && !loginPin.token, 'demo chef phone + PIN on the xyz address fails');
ok((await onXyz('POST', '/auth/signup', { name: 'x', email: 'x@x.in', password: 'password1', restaurantName: 'Nope', city: 'x', role: 'owner' })).status === 404, 'public sign-up is gone');

// table QR codes only open on their own restaurant
const dQr = (await call('GET', `/floor/tables/${dTables.tables[0].id}`, undefined, owner)).table.qrToken;
const xQr = (await onXyz('GET', `/floor/tables/${xTablesList.tables[0].id}`, undefined, xOwner)).table.qrToken;
const qrWrong = await onXyz('GET', `/guest/table/${dQr}`);
ok(qrWrong.status === 404 && qrWrong.error === 'This QR code is not valid here.', 'demo table QR on the xyz address -> 404');
ok((await call('GET', `/guest/table/${xQr}`)).status === 404, 'xyz table QR on the demo address -> 404');
ok((await onXyz('GET', `/guest/table/${xQr}`)).status === 200 && (await call('GET', `/guest/table/${dQr}`)).status === 200, 'each QR opens on its own address');
ok((await onXyz('POST', `/guest/table/${dQr}/start`, { phone: '9998887775' })).status === 404, 'a QR cannot start a guest sign-in on another restaurant');
const xQrUrl = (await onXyz('GET', `/floor/tables/${xTablesList.tables[0].id}`, undefined, xOwner)).table.qrUrl;
ok(xQrUrl.includes(XYZ) && xQrUrl.endsWith(xQr), 'QR links are built from the restaurant address');

// customers and one-time codes belong to one restaurant
const asDemoGuest = (path: string, body: unknown) => call('POST', `/guest/table/${dQr}/${path}`, body);
const asXyzGuest = (path: string, body: unknown) => onXyz('POST', `/guest/table/${xQr}/${path}`, body);
const known = (await asDemoGuest('start', { phone: '9876543210' })).knownName;
ok(known === 'Rohan' && (await asXyzGuest('start', { phone: '9876543210' })).knownName === null, 'a returning guest is greeted by name at demo, but xyz does not know them');
const P = '9990001111';
ok((await asDemoGuest('start', { phone: P })).sent && (await asXyzGuest('start', { phone: P })).sent, 'the same phone gets a code at each restaurant');
const [{ otpRows }] = await sql`select count(*)::int as "otpRows" from otps where phone = ${P}`;
ok(otpRows === 2, 'the same phone has two independent codes (one per restaurant)');
const gd = await asDemoGuest('verify', { phone: P, code: '123456', name: 'Demo Dina' });
const [{ stillX }] = await sql`select count(*)::int as "stillX" from otps where phone = ${P}`;
ok(gd.token && stillX === 1, "verifying at demo uses up only demo's code");
const gx = await asXyzGuest('verify', { phone: P, code: '123456' });
ok(gx.token && gx.needsName === true && gx.customer.name === '', "the same phone at xyz is a separate customer: the demo name is not shown");
const cr = await sql`select restaurant_id, name from customers where phone = ${P} order by restaurant_id`;
ok(cr.length === 2 && cr[0].restaurant_id !== cr[1].restaurant_id, 'one customer row per restaurant for the same phone');
ok((await asDemoGuest('start', { phone: P })).knownName === 'Demo Dina' && (await asXyzGuest('start', { phone: P })).knownName === null, 'known name comes only from the same restaurant');
const P2 = '9990002222';
await asDemoGuest('start', { phone: P2 });
const wrongPlace = await asXyzGuest('verify', { phone: P2, code: '123456' });
ok(wrongPlace.status === 400 && !wrongPlace.token, 'a code sent by demo does not verify at xyz');
await sql`delete from otps where phone in (${P}, ${P2})`;

// ids from another restaurant are refused (a manager cannot reach into the other restaurant by guessing ids)
const xyzDish = (await onXyz('GET', '/floor/menu', undefined, xOwner)).flatMap((c: any) => c.dishes)[0];
ok((await call('PATCH', `/manage/dishes/${xyzDish.id}`, { price: 100 }, owner)).status === 404, "a demo manager cannot edit an xyz dish");
ok((await call('PATCH', `/floor/tables/${xTablesList.tables[0].id}`, { seats: 9 }, owner)).status === 404, 'a demo manager cannot edit an xyz table');
const demoArea = (await call('GET', '/floor/areas', undefined, owner))[0];
ok((await onXyz('POST', '/floor/tables', { code: 'Z9', seats: 4, shape: 'square', areaId: demoArea.id }, xOwner)).status === 404, 'a table cannot be put in another restaurant\'s area');
ok((await onXyz('PUT', `/team/staff/${(await call('GET', '/team/staff', undefined, owner)).staff[0].id}/tables`, { tableIds: [] }, xOwner)).status === 404, 'xyz cannot change a demo waiter\'s tables');

// unknown addresses
ok((await call('GET', '/floor/tables', undefined, owner, 'nobody' + SUFFIX)).status === 404, 'unknown restaurant address -> 404');
ok((await call('GET', '/auth/me', undefined, undefined, 'example.com')).status === 404, 'unknown host -> 404');
ok((await call('GET', '/health', undefined, undefined, 'example.com')).status === 200, '/api/health works on any host');

// GET /api/tenant: the restaurant behind the address
const tn1 = await call('GET', '/tenant'), tn2 = await call('GET', '/tenant', undefined, undefined, XYZ);
ok(tn1.slug === 'demo' && tn1.name === 'Spice Garden' && tn1.plan === 'full' && tn1.features.analytics === true && tn1.branding && !('id' in tn1) && tn2.slug === 'xyz', '/api/tenant returns name, slug, plan, features and branding for the address');
if (!DEMO_SLUGS.length) console.log('  (DEMO_SLUGS is empty: the "demo: true" case is not exercised; run the API and this script with e.g. DEMO_SLUGS=demo,testcafe)');
ok(typeof tn1.demo === 'boolean' && tn1.demo === DEMO_SLUGS.includes('demo') && tn2.demo === DEMO_SLUGS.includes('xyz'), `/api/tenant demo flag follows DEMO_SLUGS (${DEMO_SLUGS.join(',') || 'empty'}): demo ${tn1.demo}, xyz ${tn2.demo}`);
ok((await call('GET', '/tenant', undefined, undefined, PRODUCT)).status === 404 && (await call('GET', '/tenant', undefined, undefined, PLATFORM)).status === 404 && (await call('GET', '/tenant', undefined, undefined, 'nobody' + SUFFIX)).status === 404, '/api/tenant is for restaurant addresses only (product, platform and unknown -> 404)');

// the product site and the platform panel are not restaurants
ok((await call('POST', '/auth/login', { email: 'owner@spicegarden.in', password: 'dineos123' }, undefined, PRODUCT)).status === 404, `${PRODUCT} (product site) is not a restaurant: sign-in -> 404`);
ok((await call('GET', '/floor/tables', undefined, owner, PRODUCT)).status === 404 && (await call('GET', '/floor/tables', undefined, owner, PLATFORM)).status === 404, 'restaurant routes do not exist on the product or platform address');
ok((await call('POST', '/auth/login', { email: 'owner@spicegarden.in', password: 'dineos123' }, undefined, PLATFORM)).status === 404, `${PLATFORM} is not a restaurant: sign-in -> 404`);

// live updates are checked against the address too
ok(await wsCloseCode(owner, XYZ) === 4003, 'WebSocket: demo token on the xyz address is closed with 4003');
ok(await wsCloseCode(xOwner, DEMO) === 4003, 'WebSocket: xyz token on the demo address is closed with 4003');
ok(await wsCloseCode(owner, DEMO) === null, 'WebSocket: demo token on the demo address stays open');
ok(await wsCloseCode(xOwner, XYZ) === null, 'WebSocket: xyz token on the xyz address stays open');
ok(await wsCloseCode(owner, 'nobody' + SUFFIX) === 4004, 'WebSocket: unknown address is closed with 4004');

// features: turn analytics off for xyz
const setFeature = async (name: string, on: boolean) => { await sql`update restaurants set features = jsonb_set(features, ${[name]}, ${String(on)}::jsonb) where slug = 'xyz'`; await sleep(CACHE_WAIT); };
const setStatus = async (status: string) => { await sql`update restaurants set status = ${status}::tenant_status where slug = 'xyz'`; await sleep(CACHE_WAIT); };
try {
  ok((await onXyz('GET', '/manage/analytics', undefined, xOwner)).status === 200, 'analytics works while the feature is on');
  await setFeature('analytics', false);
  const off = await onXyz('GET', '/manage/analytics', undefined, xOwner);
  ok(off.status === 403 && off.code === 'FEATURE_OFF' && off.error === 'Not enabled for this restaurant', 'analytics off -> 403 FEATURE_OFF');
  ok((await call('GET', '/manage/analytics', undefined, owner)).status === 200, 'demo still has analytics (features are per restaurant)');
  await setFeature('analytics', true);
  ok((await onXyz('GET', '/manage/analytics', undefined, xOwner)).status === 200, 'analytics back on -> works again');

  await setFeature('qrOrdering', false);
  ok((await onXyz('GET', `/guest/table/${xQr}`)).code === 'FEATURE_OFF', 'qrOrdering off -> guest pages are closed');
  await setFeature('qrOrdering', true);
  await setFeature('billing', false);
  ok((await onXyz('GET', '/floor/bills', undefined, xOwner)).code === 'FEATURE_OFF', 'billing off -> bill endpoints are closed');
  await setFeature('billing', true);
  await setFeature('kitchenQueue', false);
  const xChef = (await onXyz('POST', '/auth/pin', { phone: '9822222221', pin: '5555' })).token;
  ok((await onXyz('GET', '/kitchen/queue', undefined, xChef)).code === 'FEATURE_OFF', 'kitchenQueue off -> queue is closed');
  await setFeature('kitchenQueue', true);
  await setFeature('alerts', false);
  ok((await onXyz('GET', '/team/tasks', undefined, xWaiter)).code === 'FEATURE_OFF', 'alerts off -> task endpoints are closed');
  await setFeature('alerts', true);
  await setFeature('shifts', false);
  ok((await onXyz('PATCH', `/team/staff/${xWaiterLogin.staff.id}`, { maxParallel: 3 }, xOwner)).code === 'FEATURE_OFF', 'shifts off -> shift editing is closed');
  ok((await onXyz('PATCH', `/team/staff/${xWaiterLogin.staff.id}`, { onBreak: true }, xWaiter)).onBreak === true, 'shifts off -> a waiter can still go on break');
  ok((await onXyz('PATCH', `/team/staff/${xWaiterLogin.staff.id}`, { onBreak: false }, xWaiter)).onBreak === false, 'shifts off -> and come back from break');
  ok((await onXyz('PATCH', `/team/staff/${xWaiterLogin.staff.id}`, { onBreak: true, maxParallel: 3 }, xWaiter)).code === 'FEATURE_OFF', 'shifts off -> break together with other changes is still closed');
  await onXyz('PATCH', `/team/staff/${xWaiterLogin.staff.id}`, { onBreak: false }, xWaiter);
  await setFeature('shifts', true);

  // status: suspended -> 403 PAUSED on any request, then reactivate
  await setStatus('suspended');
  const paused = await onXyz('GET', '/floor/tables', undefined, xOwner);
  ok(paused.status === 403 && paused.code === 'PAUSED' && paused.error === 'This restaurant is paused', 'suspended restaurant -> 403 PAUSED');
  ok((await onXyz('POST', '/auth/login', { email: 'owner@xyzkitchen.in', password: 'xyzpass123' })).code === 'PAUSED', 'suspended: sign-in is refused too');
  ok((await onXyz('GET', `/guest/table/${xQr}`)).code === 'PAUSED', 'suspended: guest pages are refused too');
  ok((await call('GET', '/floor/tables', undefined, owner)).status === 200, 'suspending xyz does not affect demo');
  ok(await wsCloseCode(xOwner, XYZ) === 4003, 'suspended: WebSocket is closed');
  await setStatus('active');
  ok((await onXyz('GET', '/floor/tables', undefined, xOwner)).status === 200, 'reactivated -> works again');
} finally {
  await sql`update restaurants set status = 'active', features = ${JSON.stringify(Object.fromEntries(['qrOrdering', 'kitchenQueue', 'alerts', 'shifts', 'analytics', 'billing', 'delivery', 'onlinePayments'].map((f) => [f, true])))}::jsonb where slug = 'xyz'`;
}
// ---------- Phase 2: product site, platform panel ----------
async function phase2() {
  console.log('— product site, platform panel —');
  const run = Math.random().toString(36).slice(2, 8);
  const ipA = `10.20.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`; // each caller address has its own rate limit
  const ipB = `10.21.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const ipC = `10.22.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const pub = (method: string, path: string, body?: unknown, ip = ipC, host = PRODUCT) => call(method, '/public' + path, body, undefined, host, { 'x-real-ip': ip });
  const P = (method: string, path: string, body?: unknown, token?: string, host = PLATFORM) => call(method, '/platform' + path, body, token, host, { 'x-real-ip': ipA });
  const apply = (slug: string, extra: object = {}) => ({ restaurantName: 'Smoke ' + slug, ownerName: 'Sam Owner', phone: '9877700000', email: `sam-${slug}@smoke.example`, city: 'Pune', wantedSlug: slug, message: 'hello', ...extra });
  const mySlug = 'sm' + run, cloudSlug = 'cl' + run;

  // --- Apply on the product address ---
  const a1 = await pub('POST', '/tenant-requests', apply(mySlug), ipB);
  ok(a1.status === 201 && a1.ok === true, 'apply on the product address works');
  ok((await pub('POST', '/tenant-requests', apply('xx' + run), ipB, DEMO)).status === 404, 'apply on a restaurant address -> 404');
  ok((await pub('POST', '/tenant-requests', apply('xx' + run), ipB, PLATFORM)).status === 404, 'apply on the platform address -> 404');
  ok((await pub('POST', '/tenant-requests', { restaurantName: 'x' }, ipC)).status === 400, 'an incomplete application is refused');
  ok((await pub('POST', '/tenant-requests', apply(mySlug), ipC)).status === 409, 'applying for an address that is already requested -> 409');
  ok((await pub('POST', '/tenant-requests', apply('demo'), ipC)).status === 409, 'applying for a reserved address -> 409');
  const rl: number[] = [];
  for (let i = 0; i < 6; i++) rl.push((await pub('POST', '/tenant-requests', apply(i === 0 ? cloudSlug : `rl${i}${run}`), ipA)).status);
  ok(rl.slice(0, 5).every((x) => x === 201) && rl[5] === 429, `rate limit: 5 applications per address per hour, the 6th is refused (${rl.join(',')})`);

  // two different callers (X-Real-IP) each get their own 5 applications; X-Forwarded-For is ignored
  const rnd = () => `10.${23 + Math.floor(Math.random() * 3)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const ipD = rnd(), ipE = rnd();
  const burst = async (ip: string, tag: string, n: number, extra: Record<string, string> = {}) => { const out: number[] = []; for (let i = 0; i < n; i++) out.push((await call('POST', '/public/tenant-requests', apply(`${tag}${i}${run}`), undefined, PRODUCT, { 'x-real-ip': ip, ...extra })).status); return out; };
  const d5 = await burst(ipD, 'da', 5), e5 = await burst(ipE, 'ea', 5);
  ok(d5.every((x) => x === 201) && e5.every((x) => x === 201), 'two different callers each get their own 5 applications');
  ok((await burst(ipD, 'db', 1, { 'x-forwarded-for': '1.2.3.4' }))[0] === 429 && (await burst(ipE, 'eb', 1, { 'x-forwarded-for': '5.6.7.8' }))[0] === 429, 'each caller is limited after its own 5 (a fake X-Forwarded-For changes nothing)');
  ok((await burst(ipD, 'dc', 1, { 'x-forwarded-for': rnd() }))[0] === 429, 'rotating X-Forwarded-For does not get around the limit');

  // --- slug-available / find ---
  const av = async (slug: string) => pub('GET', `/slug-available?slug=${encodeURIComponent(slug)}`);
  ok((await av('xyz')).reason === 'taken' && (await av('demo')).reason === 'reserved' && (await av('platform')).reason === 'reserved', 'slug check: existing restaurant is taken, demo and platform are reserved');
  ok((await av('Bad Slug!')).reason === 'invalid' && (await av('-bad')).reason === 'invalid', 'slug check: invalid characters are refused');
  ok((await av(mySlug)).reason === 'taken', 'slug check: an address in an open request is taken');

  // --- Try the live demo ---
  const dm = await pub('GET', '/demo-mode');
  const wantDemos = DEMO_SLUGS.filter((x) => ['demo', 'xyz', 'testcafe'].includes(x)); // the seeded restaurants, in DEMO_SLUGS order
  ok(dm.status === 200 && dm.on === DEMO_SLUGS.length > 0 && dm.restaurants.map((d: any) => d.slug).join() === wantDemos.join() && dm.restaurants.every((d: any) => d.name && d.theme && d.url.includes(d.slug + SUFFIX) && !('id' in d) && (d.guestUrl === null || d.guestUrl.startsWith(d.url + '/t/'))), `/api/public/demo-mode: on, and the DEMO_SLUGS restaurants with name, theme, address and a guest QR link (${dm.restaurants?.map((d: any) => d.slug).join(',') || 'none'})`);
  ok((await pub('GET', '/demo-mode', undefined, ipC, DEMO)).status === 404 && (await pub('GET', '/demo-mode', undefined, ipC, PLATFORM)).status === 404, '/api/public/demo-mode answers only on the product address');
  const free = await av('free' + run);
  ok(free.available === true && free.url.includes('free' + run + SUFFIX), 'slug check: a free address is available and shows its URL');
  ok((await pub('GET', '/slug-available?slug=x', undefined, ipC, DEMO)).status === 404, 'slug check on a restaurant address -> 404');
  const found = await pub('GET', '/find?slug=xyz');
  ok(found.url?.includes('xyz' + SUFFIX) && (await pub('GET', '/find?slug=nobody' + run)).status === 404, 'find your restaurant: a code gives its address, an unknown code gives 404');

  // --- platform sign-in and token separation ---
  const login = await P('POST', '/login', { email: process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@dineos.test', password: process.env.PLATFORM_ADMIN_PASSWORD ?? 'platformpass1' });
  ok(login.token && login.admin?.email, 'platform admin signs in on the platform address');
  ok((await P('POST', '/login', { email: login.admin.email, password: 'wrong-password' })).status === 400, 'wrong platform password is refused');
  ok((await P('POST', '/login', { email: login.admin.email, password: 'x' }, undefined, DEMO)).status === 404 && (await P('POST', '/login', { email: login.admin.email, password: 'x' }, undefined, PRODUCT)).status === 404, 'platform sign-in does not exist on a restaurant or product address');
  // platform sign-in: only wrong passwords count, per address and per address + email, so one caller cannot lock out another
  const adminEmail = login.admin.email as string, adminPass = process.env.PLATFORM_ADMIN_PASSWORD ?? 'platformpass1';
  const ipF = rnd(), ipG = rnd(), ipH = rnd();
  const tryLogin = (email: string, password: string, ip: string) => call('POST', '/platform/login', { email, password }, undefined, PLATFORM, { 'x-real-ip': ip });
  const wrong: number[] = []; for (let i = 0; i < 6; i++) wrong.push((await tryLogin(adminEmail, 'bad-password-' + i, ipF)).status);
  ok(wrong.slice(0, 5).every((x) => x === 400) && wrong[5] === 429, `platform sign-in: 5 wrong passwords for one email from one address, then 429 (${wrong.join(',')})`);
  ok((await tryLogin(adminEmail, adminPass, ipG)).token, 'the same email still signs in from another address (an attacker cannot lock the admin out)');
  ok((await tryLogin(adminEmail, adminPass, ipF)).status === 429, 'the blocked address + email pair stays blocked for 15 minutes');
  ok((await tryLogin('someone.else@example.com', 'bad', ipF)).status === 400, 'the blocked address can still try a different email (pair limit, not address limit)');
  const many: number[] = []; for (let i = 0; i < 21; i++) many.push((await tryLogin(`nobody${i}-${run}@example.com`, 'bad', ipH)).status);
  ok(many.slice(0, 20).every((x) => x === 400) && many[20] === 429 && (await tryLogin(adminEmail, adminPass, ipH)).status === 429, 'platform sign-in: one address trying many emails is blocked after 20 wrong tries');
  const pt = login.token as string;

  // per-email slowdown across all addresses: after 10 wrong passwords in an hour, answers wait 1 s, 2 s, 4 s ... (never a hard block)
  const slowEmail = `slow-${run}@dineos.test`, slowPass = 'SlowPass123';
  await sql`insert into platform_admins (name, email, password_hash) values ('Slow test', ${slowEmail}, ${bcrypt.hashSync(slowPass, 8)})`;
  const timed = async (password: string, ip: string, email = slowEmail) => { const t0 = Date.now(); const r = await tryLogin(email, password, ip); return { r, ms: Date.now() - t0 }; };
  const attempts: { r: any; ms: number }[] = [];
  for (let i = 0; i < 11; i++) attempts.push(await timed('wrong-' + i, rnd()));
  ok(attempts.slice(0, 10).every((a) => a.r.status === 400 && a.ms < 900), 'slowdown: the first 10 wrong passwords (from 10 different addresses) answer at normal speed');
  ok(attempts[10].r.status === 400 && attempts[10].ms >= 950, `slowdown: the 11th wrong password for the email is delayed (${attempts[10].ms} ms)`);
  const good = await timed(slowPass, rnd());
  ok(good.r.token && good.ms >= 1900, `slowdown: the correct password still works, after a longer wait (${good.ms} ms)`);
  const [{ susp }] = await sql`select count(*)::int as susp from platform_audit_log where action = 'login.suspicious' and meta->>'email' = ${slowEmail}`;
  ok(susp === 1, 'audit row "login.suspicious" written once when the email passed 10 failures');
  const other = await timed(adminPass, rnd(), adminEmail);
  ok(other.r.token && other.ms < 900, 'another email is not slowed down');
  const ovSusp = (await P('GET', '/overview', undefined, pt)).suspicious;
  ok(ovSusp.some((e: any) => e.meta?.email === slowEmail), 'overview lists the suspicious email (red banner on the panel)');
  ok((await P('GET', '/requests', undefined, owner)).status === 401, 'restaurant owner token on /api/platform -> 401');
  ok((await P('GET', '/requests', undefined, priya)).status === 401, 'restaurant waiter token on /api/platform -> 401');
  ok((await P('GET', '/requests', undefined, g.token)).status === 401, 'guest token on /api/platform -> 401');
  ok((await P('GET', '/requests')).status === 401, 'no token on /api/platform -> 401');
  ok((await call('GET', '/floor/tables', undefined, pt, DEMO)).status === 401 && (await call('GET', '/team/tasks', undefined, pt, XYZ)).status === 401, 'platform token on a restaurant route -> 401');
  ok((await P('GET', '/requests', undefined, pt, DEMO)).status === 404, '/api/platform on a restaurant address -> 404');

  // every platform action leaves a row in the audit log
  const count = async (action: string) => (await sql`select count(*)::int as n from platform_audit_log where action = ${action}`)[0].n as number;
  const audited = async (action: string, fn: () => Promise<any>) => { const before = await count(action); const r = await fn(); ok((await count(action)) === before + 1, `audit row written: ${action}`); return r; };
  ok((await count('login')) >= 1, 'audit row written: login');

  // --- requests pipeline ---
  const list = await P('GET', '/requests', undefined, pt);
  const mine = list.requests.find((r: any) => r.wantedSlug === mySlug);
  ok(list.requests.length >= 8 && mine && ['applied', 'contacted', 'planning'].every((st) => list.requests.some((r: any) => r.status === st)), 'requests list: new applications and the seeded samples in different statuses');
  ok((await P('GET', '/requests?status=planning', undefined, pt)).requests.every((r: any) => r.status === 'planning') && (await P('GET', `/requests?q=${mySlug}`, undefined, pt)).requests.length === 1, 'requests: filter by status and search');
  const moved = await audited('request.update', () => P('PATCH', `/requests/${mine.id}`, { status: 'contacted', plan: 'basic', followUpAt: new Date(Date.now() + 86400000).toISOString() }, pt));
  ok(moved.request?.status === 'contacted' && moved.request.plan === 'basic' && moved.request.followUpAt, 'request: move to contacted, set plan and follow-up date');
  await audited('request.note', () => P('POST', `/requests/${mine.id}/notes`, { text: 'Called, wants a cafe setup' }, pt));
  const detail = await P('GET', `/requests/${mine.id}`, undefined, pt);
  ok(detail.notes.length === 1 && detail.notes[0].text.startsWith('Called') && detail.request.email.includes(mySlug), 'request detail: applicant info and notes timeline');
  const ov = await P('GET', '/overview', undefined, pt);
  ok(ov.requests.applied >= 1 && ov.restaurants.active >= 2 && Array.isArray(ov.followUpsDue), 'overview: requests by status, restaurants, follow-ups');
  ok((await P('GET', '/usage', undefined, pt)).tenants.find((t: any) => t.slug === 'demo').ordersToday >= 1, 'usage overview lists every restaurant with orders today');

  // --- create restaurant from a request ---
  const made = await audited('restaurant.create', () => P('POST', `/requests/${mine.id}/create-restaurant`, { template: 'cafe', plan: 'basic' }, pt));
  ok(made.status === 201 && made.url.includes(mySlug + SUFFIX) && made.ownerEmail === `sam-${mySlug}@smoke.example` && made.tempPassword?.length >= 10, 'create restaurant: address, owner email and one-time password are returned');
  ok(made.dns === 'skipped', 'DNS is skipped in development and does not fail the creation');
  ok((await P('POST', `/requests/${mine.id}/create-restaurant`, { template: 'cafe' }, pt)).status === 409, 'creating a second restaurant for the same request -> 409');
  const newHost = mySlug + SUFFIX;
  const asNew = (method: string, path: string, body?: unknown, token?: string) => call(method, path, body, token, newHost);
  const nl = await asNew('POST', '/auth/login', { email: made.ownerEmail, password: made.tempPassword });
  ok(nl.token && nl.staff.role === 'owner', 'the new restaurant answers on its own address and the owner signs in with the temporary password');
  ok((await asNew('GET', '/tenant')).demo === false, 'a restaurant not in DEMO_SLUGS is not a demo (demo: false)');
  const [{ plain }] = await sql`select count(*)::int as plain from staff where password_hash = ${made.tempPassword}`;
  ok(plain === 0, 'the temporary password is not stored as plain text');
  ok(!JSON.stringify(await P('GET', `/requests/${mine.id}`, undefined, pt)).includes(made.tempPassword), 'the temporary password is never returned again');
  const nt = await asNew('GET', '/floor/tables', undefined, nl.token);
  const nm = (await asNew('GET', '/floor/menu', undefined, nl.token)).flatMap((c: any) => c.dishes);
  ok(nt.tables.length === 6 && nt.tables.every((t: any) => /^C\d/.test(t.code)) && nm.length === 7, 'cafe template data is present: 6 tables with QR codes and 7 dishes');
  const [{ areas, stations }] = await sql`select (select count(*)::int from areas where restaurant_id = ${made.restaurant.id}) as areas, (select count(*)::int from stations where restaurant_id = ${made.restaurant.id}) as stations`;
  ok(areas === 1 && stations === 2, 'cafe template: 1 area, 2 stations');
  ok((await asNew('GET', '/auth/me', undefined, nl.token)).restaurant.slug === mySlug && (await asNew('GET', '/manage/analytics', undefined, nl.token)).code === 'FEATURE_OFF', 'plan "basic" applied: analytics is off for the new restaurant');
  ok((await call('GET', '/floor/tables', undefined, owner, newHost)).status === 403 && (await call('GET', '/floor/tables', undefined, nl.token, DEMO)).status === 403 && (await call('GET', '/floor/tables', undefined, nl.token, XYZ)).status === 403, 'isolation: demo and xyz tokens do not work on the new restaurant, and its token works nowhere else');
  const newQr = nt.tables[0].qrToken ?? (await asNew('GET', `/floor/tables/${nt.tables[0].id}`, undefined, nl.token)).table.qrToken;
  ok((await call('GET', `/guest/table/${newQr}`, undefined, undefined, DEMO)).status === 404 && (await asNew('GET', `/guest/table/${newQr}`)).status === 200, 'the new restaurant\'s QR opens only on its own address');
  ok((await call('GET', '/floor/tables', undefined, owner, DEMO)).tables.length === 26 && (await onXyz('GET', '/floor/tables', undefined, xOwner)).tables.length === 6, 'demo and xyz are unchanged');
  const afterCreate = await P('GET', `/requests/${mine.id}`, undefined, pt);
  ok(afterCreate.request.status === 'building' && afterCreate.request.restaurantId === made.restaurant.id && afterCreate.restaurant?.slug === mySlug, 'the request is linked to the restaurant and moved to building');

  // a cloud kitchen: no tables, 2 stations
  const cloudReq = (await P('GET', `/requests?q=${cloudSlug}`, undefined, pt)).requests[0];
  const cloud = await P('POST', `/requests/${cloudReq.id}/create-restaurant`, { template: 'cloud-kitchen' }, pt);
  const [{ cT, cS, cD }] = await sql`select (select count(*)::int from tables where restaurant_id = ${cloud.restaurant.id}) as "cT", (select count(*)::int from stations where restaurant_id = ${cloud.restaurant.id}) as "cS", (select count(*)::int from dishes where restaurant_id = ${cloud.restaurant.id}) as "cD"`;
  ok(cloud.status === 201 && cT === 0 && cS === 2 && cD > 0, 'cloud-kitchen template: no tables, 2 stations, sample dishes');

  // --- restaurants: details, features, status take effect immediately ---
  const tenants = (await P('GET', '/tenants', undefined, pt)).tenants;
  const xyzT = tenants.find((t: any) => t.slug === 'xyz'), newT = tenants.find((t: any) => t.slug === mySlug);
  ok(tenants.length >= 4 && xyzT.usage.tables === 6 && newT.dns === 'missing' && newT.plan === 'basic', 'restaurants list: status, plan, usage, DNS');
  const xd = (await P('GET', `/tenants/${xyzT.id}`, undefined, pt)).tenant;
  ok(xd.usage.staffOnDuty >= 1 && xd.usage.lastActivity !== undefined && xd.url.includes('xyz' + SUFFIX), 'restaurant detail: usage (staff on duty, orders, last activity) and address');
  await onXyz('GET', '/manage/analytics', undefined, xOwner); // warm the cache
  await audited('restaurant.features', () => P('PATCH', `/tenants/${xyzT.id}/features`, { analytics: false }, pt));
  ok((await onXyz('GET', '/manage/analytics', undefined, xOwner)).code === 'FEATURE_OFF', 'feature toggled off in the panel works on the very next request (no wait)');
  await P('PATCH', `/tenants/${xyzT.id}/features`, { analytics: true }, pt);
  ok((await onXyz('GET', '/manage/analytics', undefined, xOwner)).status === 200, 'feature toggled back on works immediately');
  ok((await P('PATCH', `/tenants/${xyzT.id}/features`, { nonsense: true }, pt)).status === 400, 'an unknown feature name is refused');
  await onXyz('GET', '/floor/tables', undefined, xOwner);
  await audited('restaurant.status', () => P('PATCH', `/tenants/${xyzT.id}/status`, { status: 'suspended' }, pt));
  const sp = await onXyz('GET', '/floor/tables', undefined, xOwner);
  ok(sp.status === 403 && sp.code === 'PAUSED', 'suspending in the panel pauses the restaurant on the very next request');
  ok((await call('GET', '/floor/tables', undefined, owner, DEMO)).status === 200, 'suspending xyz does not affect demo');
  await P('PATCH', `/tenants/${xyzT.id}/status`, { status: 'active' }, pt);
  ok((await onXyz('GET', '/floor/tables', undefined, xOwner)).status === 200, 'reactivating works immediately');
  await audited('restaurant.update', () => P('PATCH', `/tenants/${newT.id}`, { name: 'Smoke Cafe Renamed' }, pt));
  ok((await P('GET', `/tenants/${newT.id}`, undefined, pt)).tenant.name === 'Smoke Cafe Renamed', 'restaurant can be renamed');

  // --- users ---
  const nu = await audited('user.create', () => P('POST', `/tenants/${newT.id}/users`, { name: 'Mina Manager', email: `mina-${run}@smoke.example`, phone: '9877711111', role: 'manager' }, pt));
  ok(nu.status === 201 && nu.tempPassword, 'platform creates a manager with a temporary password');
  ok((await P('POST', `/tenants/${newT.id}/users`, { name: 'Dup', email: `mina-${run}@smoke.example`, phone: '9877722222', role: 'admin' }, pt)).status === 409, 'a duplicate email in the same restaurant is refused');
  ok((await asNew('POST', '/auth/login', { email: `mina-${run}@smoke.example`, password: nu.tempPassword })).token, 'the new manager signs in');
  const rp = await audited('user.reset-password', () => P('POST', `/tenants/${newT.id}/users/${nu.user.id}/reset-password`, undefined, pt));
  ok(rp.tempPassword && (await asNew('POST', '/auth/login', { email: `mina-${run}@smoke.example`, password: nu.tempPassword })).status === 400 && (await asNew('POST', '/auth/login', { email: `mina-${run}@smoke.example`, password: rp.tempPassword })).token, 'reset password: the old one stops working, the new one works');
  await audited('user.disable', () => P('PATCH', `/tenants/${newT.id}/users/${nu.user.id}`, { active: false }, pt));
  ok((await asNew('POST', '/auth/login', { email: `mina-${run}@smoke.example`, password: rp.tempPassword })).status === 400, 'a disabled user cannot sign in');
  await audited('user.enable', () => P('PATCH', `/tenants/${newT.id}/users/${nu.user.id}`, { active: true }, pt));
  ok((await P('GET', `/tenants/${newT.id}/users`, undefined, pt)).users.length === 2, 'users list shows owner and manager');
  ok((await P('POST', `/tenants/${xyzT.id}/users/${nu.user.id}/reset-password`, undefined, pt)).status === 404, 'a user of another restaurant cannot be reached through this restaurant id');

  // --- DNS ---
  const retry = await audited('restaurant.dns.retry', () => P('POST', `/tenants/${newT.id}/dns/retry`, undefined, pt));
  ok(retry.dns === 'skipped' && retry.tenant.dns === 'missing', 'Retry DNS in development is skipped and reports it');
  const cf = await import('./lib/cloudflare.js');
  const throws = (n: string) => { try { cf.assertOurName(n); return false; } catch { return true; } };
  ok(!throws('cafe-dineos') && !throws('cafe-dineos.scaleagee.com') && throws('www') && throws('mail.scaleagee.com') && throws('scaleagee.com') && throws('cafe-dineos.example.com'), 'DNS guard: only <slug>-dineos names are accepted');

  // --- audit log ---
  const au = await P('GET', '/audit?limit=200', undefined, pt);
  const acts = new Set(au.entries.map((e: any) => e.action));
  ok(['login', 'request.update', 'request.note', 'restaurant.create', 'restaurant.features', 'restaurant.status', 'restaurant.update', 'user.create', 'user.reset-password', 'user.disable', 'user.enable', 'restaurant.dns.retry'].every((a) => acts.has(a)), 'audit log lists every kind of platform action');
  ok((await P('GET', `/audit?restaurantId=${newT.id}`, undefined, pt)).entries.every((e: any) => e.restaurantId === newT.id), 'audit log can be filtered by restaurant');

  // --- a restaurant host never serves the other sites, and vice versa ---
  ok((await call('GET', '/health', undefined, undefined, PLATFORM)).status === 200, '/api/health works on every host');
  ok((await call('GET', '/auth/me', undefined, owner, PRODUCT)).status === 404, 'product address serves no restaurant routes');
}

// ---------- Phase 4: themes, landing content, public menu, uploads, look & website ----------
async function phase4() {
  console.log('— per-restaurant UI: themes, website content, uploads —');
  const TESTCAFE = 'testcafe' + SUFFIX;
  // /api/tenant carries the theme, the design tokens and the landing content
  const d = await call('GET', '/tenant'), x = await call('GET', '/tenant', undefined, undefined, XYZ), tc = await call('GET', '/tenant', undefined, undefined, TESTCAFE);
  ok(d.theme === 'base' && d.landing.heroTitle === 'Spice Garden' && Array.isArray(d.landing.highlightDishIds) && d.city === 'Pune', '/api/tenant (demo): theme base, landing content, city');
  ok(x.theme === 'modern' && x.branding.primary === '#10b981' && x.branding.font === 'Poppins' && x.branding.radius === 'lg', '/api/tenant (xyz): theme modern with its colours, font and radius');
  ok(tc.theme === 'classic' && tc.branding.background === '#faf6ef' && tc.branding.density === 'compact' && tc.plan === 'cafe', '/api/tenant (testcafe): theme classic, light colours, compact density');
  ok(!('id' in d) && !('dnsRecordId' in d) && !('createdAt' in d) && ['name', 'slug', 'plan', 'features', 'branding', 'theme', 'landing', 'city', 'address'].every((k) => k in d), '/api/tenant does not leak internal fields');

  // public menu: no sign-in, only available dishes, no empty categories
  const pm = await call('GET', '/site/menu', undefined, undefined, XYZ);
  const pmDishes = pm.flatMap((c: any) => c.dishes);
  ok(Array.isArray(pm) && pmDishes.length >= 5 && pm.every((c: any) => c.dishes.length > 0), 'public menu: categories with dishes, no sign-in needed');
  const xOwnerTok = xOwner;
  const victim = pmDishes[0];
  await onXyz('PATCH', `/kitchen/dishes/${victim.id}/stock`, { available: false }, xOwnerTok);
  ok(!(await call('GET', '/site/menu', undefined, undefined, XYZ)).flatMap((c: any) => c.dishes).some((dd: any) => dd.id === victim.id), 'public menu hides a dish that is out of stock');
  await onXyz('PATCH', `/kitchen/dishes/${victim.id}/stock`, { available: true }, xOwnerTok);
  ok((await call('GET', '/site/menu', undefined, undefined, PRODUCT)).status === 404 && (await call('GET', '/site/menu', undefined, undefined, PLATFORM)).status === 404, 'public menu is for restaurant addresses only');

  // owner edits the website content and logo (not theme, not overrides)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const upload = (token: string, host: string, bytes: Buffer, filename: string, path = '/manage/upload') => new Promise<any>((resolve, reject) => {
    const boundary = '----smoke' + Math.random().toString(36).slice(2);
    const body = Buffer.concat([Buffer.from(`--${boundary}\r\ncontent-disposition: form-data; name="file"; filename="${filename}"\r\ncontent-type: application/octet-stream\r\n\r\n`), bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]);
    const req = http.request(API + path, { method: 'POST', headers: { host, authorization: 'Bearer ' + token, 'content-type': 'multipart/form-data; boundary=' + boundary, 'content-length': body.length, 'x-real-ip': ipOf(host) } }, (res) => {
      let buf = ''; res.on('data', (c) => (buf += c)); res.on('end', () => { let j: any = {}; try { j = JSON.parse(buf); } catch { /* */ } resolve({ status: res.statusCode, ...j }); });
    });
    req.on('error', reject); req.write(body); req.end();
  });
  const ipOf = (_host: string) => '10.30.0.1';
  const up = await upload(owner, DEMO, png, 'logo.png');
  ok(up.status === 201 && /^\/uploads\/\d+\/[\w-]+\.png$/.test(up.url), 'owner uploads a logo: stored under /uploads/<restaurant>/');
  const served = await new Promise<any>((resolve) => http.get(API.replace(/\/api$/, '') + up.url, { headers: { host: DEMO } }, (res) => { const parts: Buffer[] = []; res.on('data', (c) => parts.push(c)); res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], len: Buffer.concat(parts).length, nosniff: res.headers['x-content-type-options'] })); }));
  ok(served.status === 200 && served.type === 'image/png' && served.len === png.length && served.nosniff === 'nosniff', 'the uploaded picture is served with the right type');
  ok((await upload(owner, DEMO, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'logo.svg')).status === 400, 'an SVG (could carry a script) is refused');
  ok((await upload(owner, DEMO, Buffer.from('not an image at all'), 'logo.png')).status === 400, 'a file that is not really an image is refused, whatever its name says');
  ok((await upload(owner, DEMO, Buffer.concat([png, Buffer.alloc(2.2 * 1024 * 1024)]), 'big.png')).status === 413, 'an image over 2 MB is refused');
  ok((await upload(priya, DEMO, png, 'logo.png')).status === 403, 'a waiter cannot upload');
  const before = await call('GET', '/tenant');
  const saved = await call('PATCH', '/manage/website', { landing: { heroTitle: 'Spice Garden, FC Road', phone: '+91 90000 11111' }, logoUrl: up.url }, owner);
  const after = await call('GET', '/tenant');
  ok(saved.landing.heroTitle === 'Spice Garden, FC Road' && after.landing.heroTitle === 'Spice Garden, FC Road' && after.landing.about === before.landing.about && after.branding.logoUrl === up.url, 'owner saves website content and logo; it shows on /api/tenant at once; fields not sent stay');
  ok((await call('PATCH', '/manage/website', { landing: { mapLink: 'javascript:alert(1)' } }, owner)).status === 400, 'a javascript: link is refused');
  ok((await call('PATCH', '/manage/website', { landing: { heroTitle: 'x'.repeat(500) } }, owner)).status === 400, 'too-long text is refused');
  ok((await call('PATCH', '/manage/website', { theme: 'modern' }, owner)).status === 400, 'the owner cannot set the theme (the platform team does)');
  ok((await call('PATCH', '/manage/website', { landing: { heroTitle: 'Nope' } }, priya)).status === 403, 'a waiter cannot edit the website');
  await call('PATCH', '/manage/website', { landing: { heroTitle: before.landing.heroTitle, phone: before.landing.phone }, logoUrl: '' }, owner);
  ok(!(await call('GET', '/tenant')).branding.logoUrl, 'the logo can be removed');

  // ---- Phase 4.1: rooms are per restaurant; guests hear stock changes; uploads are scoped to the caller's restaurant ----
  const apiPort = new URL(API).port || '80';
  const sock = (host: string, token: string) => new Promise<{ msgs: string[]; close: () => void }>((resolve, reject) => {
    const ws = new WebSocket(`ws://${host}:${apiPort}/ws?token=${encodeURIComponent(token)}`);
    const msgs: string[] = [];
    ws.onmessage = (e) => msgs.push(String(e.data));
    ws.onopen = () => resolve({ msgs, close: () => ws.close() });
    ws.onerror = () => reject(new Error('socket error'));
  });
  const xGuestTok = (await onXyz('POST', `/guest/table/${xQr}/start`, { phone: '9990003333' })).sent ? (await onXyz('POST', `/guest/table/${xQr}/verify`, { phone: '9990003333', code: '123456', name: 'Xena' })).token as string : '';
  const dGuestTok = g.token as string;                       // a demo guest (signed in earlier)
  const ravi2 = (await call('POST', '/auth/pin', { phone: '9822222221', pin: '2222' })).token as string;
  const S = {
    demoChef: await sock(DEMO, ravi2), demoWaiter: await sock(DEMO, priya), demoOwner: await sock(DEMO, owner), demoGuest: await sock(DEMO, dGuestTok),
    xyzOwner: await sock(XYZ, xOwner), xyzWaiter: await sock(XYZ, xWaiter), xyzGuest: await sock(XYZ, xGuestTok),
  };
  type SockName = keyof typeof S;
  await sleep(500);
  const marks = () => Object.fromEntries((Object.keys(S) as SockName[]).map((k) => [k, S[k].msgs.length])) as Record<SockName, number>;
  const m0 = marks();
  const xDish = (await onXyz('GET', '/floor/menu', undefined, xOwner)).flatMap((cat: any) => cat.dishes)[0];
  await onXyz('PATCH', `/kitchen/dishes/${xDish.id}/stock`, { available: false }, xOwner);
  await sleep(1200);
  const got = (k: SockName, since: Record<SockName, number>) => S[k].msgs.slice(since[k]).some((m) => m.includes('menu.updated'));
  ok(got('xyzOwner', m0) && got('xyzWaiter', m0), 'menu.updated in xyz reaches the xyz owner and waiter sockets');
  ok(!got('demoChef', m0) && !got('demoWaiter', m0) && !got('demoOwner', m0) && !got('demoGuest', m0), 'menu.updated in xyz does NOT reach any demo chef, waiter, owner or guest socket');
  ok(got('xyzGuest', m0), 'a guest of xyz hears the menu change (guest room per restaurant)');
  const gMenu = await onXyz('POST', '/guest/me/orders', { items: [{ dishId: xDish.id, qty: 1 }] }, xGuestTok);
  ok(gMenu.status === 409 && /ran out/.test(gMenu.error ?? '') && gMenu.error.includes(xDish.name), `ordering an unavailable dish gives a friendly message ("${gMenu.error}")`);
  const x1 = (await onXyz('GET', '/floor/tables', undefined, xOwner)).tables.find((t: any) => t.code === 'X1');
  const staffOrder = await onXyz('POST', '/floor/orders', { sessionId: x1.sessionId, items: [{ dishId: xDish.id, qty: 1, guestNo: 0 }] }, xOwner);
  ok(staffOrder.status === 409, 'staff cannot order an unavailable dish either');
  await onXyz('PATCH', `/kitchen/dishes/${xDish.id}/stock`, { available: true }, xOwner);
  await sleep(600);
  // and the other way round: a demo change stays in demo
  const m1 = marks();
  const dDish = (await call('GET', '/floor/menu', undefined, owner)).flatMap((cat: any) => cat.dishes)[0];
  await call('PATCH', `/kitchen/dishes/${dDish.id}/stock`, { available: false }, owner);
  await call('PATCH', `/kitchen/dishes/${dDish.id}/stock`, { available: true }, owner);
  await sleep(1200);
  ok(got('demoChef', m1) && got('demoWaiter', m1) && got('demoGuest', m1) && !got('xyzOwner', m1) && !got('xyzWaiter', m1) && !got('xyzGuest', m1), 'a menu change in demo reaches demo (staff and guests) and nothing in xyz');
  Object.values(S).forEach((s) => s.close());

  // uploads: each restaurant can only touch its own folder
  const upA = await upload(owner, DEMO, png, 'a.png'), upB = await upload(xOwner, XYZ, png, 'b.png');
  const ridOf = (u: string) => Number(/^\/uploads\/(\d+)\//.exec(u)![1]);
  const nameOf = (u: string) => u.split('/').pop()!;
  const fetchUp = (u: string) => new Promise<number>((resolve) => http.get(API.replace(/\/api$/, '') + u, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode ?? 0)); }));
  ok(upA.status === 201 && upB.status === 201 && ridOf(upA.url) !== ridOf(upB.url), 'demo and xyz uploads land in different folders (uploads/<restaurantId>/)');
  ok((await call('DELETE', `/manage/upload/${nameOf(upB.url)}`, undefined, owner)).status === 404 && (await fetchUp(upB.url)) === 200, 'the demo owner cannot delete an xyz file (it is still there)');
  ok((await call('DELETE', '/manage/upload/..%2F' + ridOf(upB.url) + '%2F' + nameOf(upB.url), undefined, owner)).status === 404 && (await fetchUp(upB.url)) === 200, "a path-traversal file name does not reach another restaurant's folder");
  ok((await call('PATCH', '/manage/website', { logoUrl: upB.url }, owner)).status === 400, 'the demo owner cannot use an xyz picture on the demo website');
  const sneaky = await upload(xOwner, XYZ, png, '../' + ridOf(upA.url) + '/' + nameOf(upA.url));
  ok(sneaky.status === 201 && ridOf(sneaky.url) === ridOf(upB.url) && nameOf(sneaky.url) !== nameOf(upA.url) && (await fetchUp(upA.url)) === 200, "a crafted upload file name cannot overwrite another restaurant's file (names are chosen by the server)");
  ok((await call('DELETE', `/manage/upload/${nameOf(upA.url)}`, undefined, xOwner, XYZ)).status === 404 && (await fetchUp(upA.url)) === 200, 'the xyz owner cannot delete a demo file either');
  ok((await call('DELETE', `/manage/upload/${nameOf(upB.url)}`, undefined, priya)).status === 403, 'a waiter cannot delete pictures');
  ok((await call('DELETE', `/manage/upload/${nameOf(upA.url)}`, undefined, owner)).ok === true && (await fetchUp(upA.url)) === 404, 'an owner deletes their own picture');
  ok((await call('DELETE', `/manage/upload/${nameOf(upB.url)}`, undefined, xOwner, XYZ)).ok === true && (await fetchUp(upB.url)) === 404 && (await fetchUp(sneaky.url)) === 200, 'the xyz owner deletes their own picture; their other picture is untouched');

  // platform: look & website
  const pLogin = await call('POST', '/platform/login', { email: process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@dineos.test', password: process.env.PLATFORM_ADMIN_PASSWORD ?? 'platformpass1' }, undefined, PLATFORM, { 'x-real-ip': '10.31.0.9' });
  const PT = pLogin.token as string;
  const PL = (method: string, path: string, body?: unknown) => call(method, '/platform' + path, body, PT, PLATFORM, { 'x-real-ip': '10.31.0.9' });
  const tenants = (await PL('GET', '/tenants')).tenants;
  const xyzId = tenants.find((t: any) => t.slug === 'xyz').id, cafeId = tenants.find((t: any) => t.slug === 'testcafe').id;
  const look = await PL('GET', `/tenants/${xyzId}/look`);
  const manifest = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'generated', 'ui-manifest.json'), 'utf8'));
  ok(look.theme === 'modern' && look.branding.font === 'Poppins' && Array.isArray(look.themes) && look.themes.some((t: any) => t.name === 'classic') && look.url.includes('xyz' + SUFFIX), 'platform: look of a restaurant (theme, tokens, themes, address)');
  ok(JSON.stringify((await PL('GET', `/tenants/${tenants.find((t: any) => t.slug === 'demo').id}/look`)).overrides) === JSON.stringify(manifest.tenants.demo ?? []) && (manifest.tenants.demo ?? []).length > 0, 'platform: lists the screens the demo restaurant overrides (from the generated manifest)');
  const nAudit = (await sql`select count(*)::int as n from platform_audit_log where action = 'restaurant.look'`)[0].n as number;
  const lookPatch = await PL('PATCH', `/tenants/${cafeId}/look`, { theme: 'base', branding: { primary: '#123456', font: 'Lora' } });
  const t2 = await call('GET', '/tenant', undefined, undefined, TESTCAFE);
  ok(lookPatch.theme === 'base' && t2.theme === 'base' && t2.branding.primary === '#123456' && !t2.branding.background, 'platform changes theme and tokens: live on /api/tenant at once (branding replaced whole)');
  ok(((await sql`select count(*)::int as n from platform_audit_log where action = 'restaurant.look'`)[0].n as number) === nAudit + 1, 'audit row written: restaurant.look');
  ok((await PL('PATCH', `/tenants/${cafeId}/look`, { theme: 'neon' })).status === 400 && (await PL('PATCH', `/tenants/${cafeId}/look`, { branding: { primary: 'red' } })).status === 400 && (await PL('PATCH', `/tenants/${cafeId}/look`, { branding: { font: 'Comic Sans' } })).status === 400, 'platform: unknown theme, bad colour and unknown font are refused');
  await PL('PATCH', `/tenants/${cafeId}/look`, { theme: 'classic', branding: tc.branding, landing: tc.landing });   // put testcafe back
  const pUp = await upload(PT, PLATFORM, png, 'hero.png', `/platform/tenants/${cafeId}/upload`);
  ok(pUp.status === 201 && Number(pUp.url.split('/')[2]) === cafeId, 'platform uploads a picture into the folder of the chosen restaurant');
  ok((await PL('DELETE', `/tenants/${xyzId}/upload/${pUp.url.split('/').pop()}`)).status === 404, 'platform delete only looks in the restaurant named in the address, another restaurant file name does not work');
  ok((await PL('DELETE', `/tenants/${cafeId}/upload/${pUp.url.split('/').pop()}`)).ok === true, 'platform deletes a picture of the chosen restaurant');
  ok((await call('PATCH', `/platform/tenants/${cafeId}/look`, { theme: 'base' }, owner, PLATFORM)).status === 401, 'a restaurant owner token cannot change a look');
}

/** every file under a folder */
const walkFiles = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walkFiles(p) : [p]; });

/** Demo mode safety: the viewer is read-only everywhere, real logins never leak, demo applications go away, and "off" really is off */
async function phaseDemo() {
  console.log('— demo mode safety —');
  const ip = { 'x-real-ip': '10.41.0.' + Math.floor(Math.random() * 250) };
  const P = (method: string, path: string, body?: unknown, token?: string) => call(method, '/platform' + path, body, token, PLATFORM, ip);
  const ownerEmail = (process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@dineos.test').toLowerCase(), ownerPass = process.env.PLATFORM_ADMIN_PASSWORD ?? 'platformpass1';
  const owner = (await P('POST', '/login', { email: ownerEmail, password: ownerPass })).token as string;
  ok(!!owner, 'demo: the real admin signs in');
  const leaks = (x: unknown) => { const t = JSON.stringify(x).toLowerCase(); return t.includes(ownerEmail) || t.includes(ownerPass.toLowerCase()); };

  // the viewer account: from PLATFORM_DEMO_EMAIL when set (as on the server), otherwise a throwaway one made here
  let vEmail = process.env.PLATFORM_DEMO_EMAIL?.trim().toLowerCase(), vPass = process.env.PLATFORM_DEMO_PASSWORD ?? '';
  if (!vEmail) {
    vEmail = `viewer-${Math.random().toString(36).slice(2, 8)}@smoke.example`; vPass = 'viewer-' + Math.random().toString(36).slice(2, 10);
    await sql`insert into platform_admins (name, email, password_hash, role) values ('Smoke viewer', ${vEmail}, ${bcrypt.hashSync(vPass, 4)}, 'viewer')`;
    console.log('  (PLATFORM_DEMO_EMAIL is not set: the sign-in page offer is not checked)');
  }
  const pdm = await call('GET', '/platform/demo-mode', undefined, undefined, PLATFORM, ip);
  if (process.env.PLATFORM_DEMO_EMAIL) ok(pdm.on === true && pdm.viewer?.email === vEmail && pdm.viewer?.password === vPass, '/api/platform/demo-mode offers the read-only demo viewer while demo mode is on');
  ok(!leaks(pdm) && pdm.viewer?.email !== ownerEmail, '/api/platform/demo-mode never contains the real admin');
  ok((await call('GET', '/platform/demo-mode', undefined, undefined, PRODUCT, ip)).status === 404, '/api/platform/demo-mode answers only on the platform address');
  ok(!leaks(await call('GET', '/public/demo-mode', undefined, undefined, PRODUCT, ip)), '/api/public/demo-mode never contains the real admin');

  const vl = await P('POST', '/login', { email: vEmail, password: vPass });
  const viewer = vl.token as string;
  ok(!!viewer && vl.admin?.role === 'viewer' && (await P('GET', '/me', undefined, viewer)).role === 'viewer', 'demo viewer signs in, role viewer');
  ok((await P('GET', '/me', undefined, owner)).role === 'owner', 'the real admin is role owner');

  // every platform route that changes something answers 403 to the viewer (taken from the router itself, so a new route is covered too)
  const tenants = (await P('GET', '/tenants', undefined, owner)).tenants as any[];
  const demoT = tenants.find((t) => t.slug === 'demo'), xyzT = tenants.find((t) => t.slug === 'xyz');
  const users = (await P('GET', `/tenants/${xyzT.id}/users`, undefined, owner)).users as any[];
  const reqs = (await P('GET', '/requests', undefined, owner)).requests as any[];
  const fill = (p: string) => p.replace(':uid', String(users[0].id)).replace(':file', 'abcdefgh1234.png').replace(':id', String(p.startsWith('/requests') ? reqs[0].id : xyzT.id));
  const writes = platformRoutes.routes.filter((r) => !['GET', 'HEAD', 'ALL', 'OPTIONS'].includes(r.method) && r.path !== '/login');
  const before = await sql`select (select count(*)::int from platform_audit_log) as audit, (select count(*)::int from request_notes) as notes, (select count(*)::int from restaurants) as rs, (select string_agg(status::text || plan || features::text, ',' order by id) from restaurants) as st, (select count(*)::int from staff) as staff, (select string_agg(status::text, ',' order by id) from tenant_requests) as rq`;
  const refused: string[] = [], let_through: string[] = [];
  for (const r of writes) {
    const res = await P(r.method, fill(r.path), { status: 'suspended', text: 'x', plan: 'basic', name: 'Viewer Was Here', email: 'v@x.test', phone: '9999999999', role: 'owner', active: false, theme: 'base', analytics: false, template: 'cafe' }, viewer);
    (res.status === 403 && res.error === READ_ONLY ? refused : let_through).push(`${r.method} ${r.path}`);
  }
  const after = await sql`select (select count(*)::int from platform_audit_log) as audit, (select count(*)::int from request_notes) as notes, (select count(*)::int from restaurants) as rs, (select string_agg(status::text || plan || features::text, ',' order by id) from restaurants) as st, (select count(*)::int from staff) as staff, (select string_agg(status::text, ',' order by id) from tenant_requests) as rq`;
  ok(writes.length >= 12 && let_through.length === 0, `demo viewer gets 403 "${READ_ONLY}" on every platform mutation (${refused.length} of ${writes.length} routes${let_through.length ? '; NOT refused: ' + let_through.join(', ') : ''})`);
  ok(JSON.stringify(before) === JSON.stringify(after), 'nothing changed in the database after the viewer tried every mutation');

  // the viewer can open every page; no answer contains the real admin's login
  const reads = platformRoutes.routes.filter((r) => r.method === 'GET' && r.path !== '/demo-mode' && !r.path.includes('*'));
  const leaked: string[] = [], failed: string[] = [];
  for (const r of reads) {
    const res = await P('GET', fill(r.path).replace(':id', String(demoT.id)), undefined, viewer);
    if (res.status !== 200) failed.push(`${r.path} ${res.status}`);
    if (leaks(res)) leaked.push(r.path);
  }
  ok(failed.length === 0, `demo viewer opens every platform page (${reads.length} GET routes${failed.length ? '; failed: ' + failed.join(', ') : ''})`);
  // a real admin's email and an address in the audit log are hidden from the viewer, not from the owner
  await sql`insert into platform_audit_log (admin_id, action, meta) values ((select id from platform_admins where email = ${ownerEmail}), 'login.suspicious', ${JSON.stringify({ email: ownerEmail, ip: '203.0.113.7', note: `from 198.51.100.4 by ${ownerEmail}` })}::jsonb)`;
  const vAudit = await P('GET', '/audit?limit=500', undefined, viewer), oAudit = await P('GET', '/audit?limit=500', undefined, owner);
  ok(leaked.length === 0 && !leaks(vAudit) && !JSON.stringify(vAudit).includes('203.0.113.7') && !JSON.stringify(vAudit).includes('198.51.100.4'), `no viewer answer contains the real admin's email or password, and the audit log hides emails and IP addresses${leaked.length ? ' (leaked: ' + leaked.join(', ') + ')' : ''}`);
  ok(JSON.stringify(oAudit).includes('203.0.113.7') && JSON.stringify(oAudit).includes(ownerEmail), 'the real admin still sees the full audit log');
  // applicants' contact details: masked for the viewer except demo applications
  const realReq = reqs.find((r) => !r.isDemo);
  const vReq = (await P('GET', `/requests/${realReq.id}`, undefined, viewer)).request;
  ok(vReq.phone !== realReq.phone && vReq.phone.includes('•') && vReq.email !== realReq.email && (await P('GET', `/requests/${realReq.id}`, undefined, owner)).request.phone === realReq.phone, "the viewer sees a real applicant's phone and email masked; the admin sees them");
  const xyzUsers = (await P('GET', `/tenants/${xyzT.id}/users`, undefined, viewer)).users;
  ok(DEMO_SLUGS.includes('xyz') || xyzUsers.every((u: any) => !u.email || u.email.includes('•')), "the viewer sees a non-demo restaurant's user emails masked");

  // the built pages never carry the real admin's login (only scanned when a build exists)
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const files = ['apps/web/dist', 'apps/platform/dist'].map((d) => join(root, d)).filter(existsSync).flatMap((d) => walkFiles(d));
  const inBundle = files.filter((p) => { const t = readFileSync(p, 'utf8').toLowerCase(); return t.includes(ownerEmail) || t.includes(ownerPass.toLowerCase()); });
  ok(inBundle.length === 0, `the real admin's login is in no built page or script (${files.length} files scanned${inBundle.length ? '; found in ' + inBundle.join(', ') : ''})`);

  // demo applications: tagged, listed with isDemo, deleted after 24 h (which frees the address); real ones stay
  const run = Math.random().toString(36).slice(2, 7);
  const app = (slug: string, demo?: boolean) => call('POST', '/public/tenant-requests', { restaurantName: 'Demo ' + slug, ownerName: 'Sam Demo', phone: '9876500000', email: `d-${slug}@smoke.example`, city: 'Pune', wantedSlug: slug, message: '', ...(demo ? { demo: true } : {}) }, undefined, PRODUCT, { 'x-real-ip': '10.42.0.' + Math.floor(Math.random() * 250) });
  const dSlug = `demo-cafe-${run}`, rSlug = `real-${run}`;
  ok((await app(dSlug, true)).status === 201 && (await app(rSlug)).status === 201, 'apply: a demo application and a real one are accepted');
  const [dRow] = await sql`select id, is_demo from tenant_requests where wanted_slug = ${dSlug}`, [rRow] = await sql`select id, is_demo from tenant_requests where wanted_slug = ${rSlug}`;
  ok(dRow.is_demo === true && rRow.is_demo === false, 'the demo application is tagged is_demo, the real one is not');
  ok((await P('GET', '/requests', undefined, owner)).requests.find((r: any) => r.id === dRow.id)?.isDemo === true, 'the panel lists it with isDemo (Demo badge, Hide demo filter)');
  await sql`update tenant_requests set created_at = now() - interval '25 hours' where id in (${dRow.id}, ${rRow.id})`;
  const gone = await purgeDemoRequests();
  const left = await sql`select wanted_slug from tenant_requests where id in (${dRow.id}, ${rRow.id})`;
  ok(gone >= 1 && left.length === 1 && left[0].wanted_slug === rSlug, 'demo applications older than 24 h are deleted; real ones stay');
  ok((await call('GET', `/public/slug-available?slug=${dSlug}`, undefined, undefined, PRODUCT, ip)).available === true, "the deleted demo application's address is free again");

  // ---- demo mode OFF: a second API with DEMO_SLUGS empty, same database ----
  const offPort = Number(process.env.OFF_API_PORT ?? 4199), OFF = `http://localhost:${offPort}/api`;
  const apiDir = join(dirname(fileURLToPath(import.meta.url)), '..');
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], { cwd: apiDir, env: { ...process.env, PORT: String(offPort), DEMO_SLUGS: '' }, stdio: 'ignore' });
  try {
    let up = false; for (let i = 0; i < 60 && !up; i++) { await sleep(500); up = await callTo(OFF, 'GET', '/health').then((r) => r.ok === true, () => false); }
    ok(up, `demo-off API started on :${offPort}`);
    const off = (method: string, path: string, body?: unknown, token?: string, host = DEMO) => callTo(OFF, method, path, body, token, host, ip);
    const tns = await Promise.all(['demo', 'xyz', 'testcafe'].map((x) => off('GET', '/tenant', undefined, undefined, x + SUFFIX)));
    ok(tns.every((t) => t.demo === false), 'demo off: /api/tenant says demo: false for every restaurant (so no fill buttons anywhere)');
    const pm = await off('GET', '/public/demo-mode', undefined, undefined, PRODUCT);
    ok(pm.on === false && pm.restaurants.length === 0 && pm.panel === null, 'demo off: /api/public/demo-mode is { on: false, restaurants: [], panel: null }');
    const pp = await off('GET', '/platform/demo-mode', undefined, undefined, PLATFORM);
    ok(pp.on === false && pp.viewer === null, 'demo off: /api/platform/demo-mode is { on: false, viewer: null } (no account offered on the sign-in page)');
    ok((await off('POST', '/platform/login', { email: vEmail, password: vPass }, undefined, PLATFORM)).status === 403 && (await off('GET', '/platform/me', undefined, viewer, PLATFORM)).status === 401, 'demo off: the viewer cannot sign in and its token stops working');
    ok((await off('GET', '/platform/me', undefined, owner, PLATFORM)).role === 'owner', 'demo off: the real admin is unaffected');
    const oSlug = `off-${run}`;
    await off('POST', '/public/tenant-requests', { restaurantName: 'Off ' + run, ownerName: 'Sam Off', phone: '9876500001', email: `o-${run}@smoke.example`, city: 'Pune', wantedSlug: oSlug, message: '', demo: true }, undefined, PRODUCT);
    ok((await sql`select is_demo from tenant_requests where wanted_slug = ${oSlug}`)[0]?.is_demo === false, 'demo off: an application that says demo: true is NOT tagged (so it is never deleted)');
  } finally { child.kill(); }
}

// the demo viewer (from PLATFORM_DEMO_*) before anything asks for demo mode: the API caches that check for 30 s
if (process.env.PLATFORM_DEMO_EMAIL) console.log('  ' + await upsertDemoViewer());
await phase2();
await phase4();
await phaseDemo();
await sql.end();

console.log(`\n${failures ? failures + ' check(s) failed' : 'All checks passed'}`);
process.exit(failures ? 1 : 0);
export {};
