/**
 * End-to-end check against a running API and a freshly seeded database (restaurants "demo" and "xyz").
 * Run: pnpm --filter @dineos/api test:flow
 * Every request carries a Host header: the API finds the restaurant from it. The server under test needs
 * TENANT_SUFFIX=-dineos.localhost and a short TENANT_CACHE_MS (e.g. 300) so status / feature changes show up quickly.
 */
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { sql } from './db/client.js';

const API = process.env.API_URL ?? 'http://localhost:4000/api';
const SUFFIX = process.env.TENANT_SUFFIX ?? '-dineos.localhost';
const DEMO = 'demo' + SUFFIX, XYZ = 'xyz' + SUFFIX, LEGACY = process.env.LEGACY_HOST ?? 'dineos.scaleagee.com';
const CACHE_WAIT = Number(process.env.TENANT_CACHE_MS ?? 60000) + 250;
let failures = 0;
const ok = (cond: unknown, msg: string) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failures++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** one request; `host` is the restaurant address the browser would be on (default: demo) */
function call(method: string, path: string, body?: unknown, token?: string, host = DEMO): Promise<any> {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request(API + path, { method, headers: { host, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(data ? { 'content-length': Buffer.byteLength(data) } : {}) } }, (res) => {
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

// the original address is the demo restaurant
const legacy = await call('POST', '/auth/login', { email: 'owner@spicegarden.in', password: 'dineos123' }, undefined, LEGACY);
ok(legacy.token && legacy.staff.restaurantId === me1.restaurant.id, `${LEGACY} opens the demo restaurant`);
ok((await call('GET', '/floor/tables', undefined, legacy.token, LEGACY)).tables.length === 26, `${LEGACY} shows the demo tables`);
ok((await call('GET', '/floor/tables', undefined, owner, LEGACY)).tables.length === 26, 'a token from demo-dineos works on the legacy address (same restaurant)');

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
await sql.end();

console.log(`\n${failures ? failures + ' check(s) failed' : 'All checks passed'}`);
process.exit(failures ? 1 : 0);
export {};
