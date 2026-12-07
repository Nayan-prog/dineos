import { Hono } from 'hono';
import type { Context, Next } from 'hono';
import { z } from 'zod';
import { and, desc, eq, ilike, or, sql as dsql } from 'drizzle-orm';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { FEATURES, PLANS, REQUEST_STATUSES, TEMPLATES, type Plan, type TemplateName } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';
import { zValidator } from '../lib/validate.js';
import { onlyHost, platformHost, tenantUrl } from '../lib/hosts.js';
import { clientIp, limiter } from '../lib/ratelimit.js';
import { fail } from '../lib/service.js';
import { clearTenantCache } from '../lib/tenant.js';
import { applyTemplate } from '../lib/templates.js';
import { createDnsRecord } from '../lib/cloudflare.js';
import { slugState } from '../lib/slugs.js';
import { demoOn, demoViewer, isDemoSlug } from '../lib/demo.js';
import type { PlatformDemoMode } from '@dineos/shared';

/**
 * Our own panel's API. Answers only on PLATFORM_HOST. Its tokens are signed with PLATFORM_JWT_SECRET, a different secret from restaurant
 * tokens, so a restaurant (staff or guest) token is never accepted here and a platform token is never accepted by a restaurant.
 */
declare module 'hono' {
  interface ContextVariableMap { admin: { id: number; name: string; email: string; role: 'owner' | 'viewer' } }
}

export const platform = new Hono();
platform.use('*', onlyHost(platformHost));

const secret = () => new TextEncoder().encode(platformJwtSecret());
// Only wrong passwords count. An address is blocked after 20 of them, and one address + email pair after 5 (so someone guessing
// passwords from their own address cannot lock the real admin out from another address).
const failsByIp = limiter(Number(process.env.PLATFORM_LOGIN_IP_FAILS ?? 20), 15 * 60 * 1000);
// Across all addresses: after 10 wrong passwords for one email in an hour, every further attempt for it answers more slowly
// (1 s, 2 s, 4 s ... up to 30 s), correct or not. Nothing is blocked, so nobody can lock the real admin out.
const SLOW_AFTER = 10;
const failsByEmail = limiter(1_000_000, 60 * 60 * 1000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const failsByPair = limiter(Number(process.env.PLATFORM_LOGIN_PAIR_FAILS ?? 5), 15 * 60 * 1000);

const unauthorized = (msg = 'Sign in first') => fail(401, msg);
export const READ_ONLY = 'Demo account is read-only';
const isViewer = (c: Context) => c.get('admin')?.role === 'viewer';

async function requirePlatform(c: Context, next: Next) {
  const h = c.req.header('authorization');
  if (!h?.startsWith('Bearer ')) unauthorized();
  let id = 0;
  try {
    const { payload } = await jwtVerify(h!.slice(7), secret());
    if (payload.kind !== 'platform') throw new Error('not a platform token');
    id = Number(payload.sub);
  } catch { unauthorized('Session expired, sign in again'); }
  const [a] = await db.select().from(s.platformAdmins).where(eq(s.platformAdmins.id, id));
  if (!a || !a.active) unauthorized('This account is switched off');
  if (a!.role === 'viewer' && !demoOn()) unauthorized('The demo account is switched off');
  c.set('admin', { id: a!.id, name: a!.name, email: a!.email, role: a!.role === 'viewer' ? 'viewer' : 'owner' });
  await next();
}

const audit = (c: Context, action: string, o: { restaurantId?: number; requestId?: number; meta?: Record<string, unknown> } = {}) =>
  db.insert(s.platformAudit).values({ adminId: c.get('admin')?.id ?? null, action, restaurantId: o.restaurantId ?? null, requestId: o.requestId ?? null, meta: o.meta ?? {} });

const tempPassword = () => { const A = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from(randomBytes(12), (b) => A[b % A.length]).join(''); };
const idParam = (c: Context, name = 'id') => { const n = Number(c.req.param(name)); if (!Number.isInteger(n) || n < 1) fail(404, 'Not found'); return n; };

// ---------- demo mode (no sign-in): the sign-in page offers the read-only demo viewer, never any other account ----------
platform.get('/demo-mode', async (c) => c.json<PlatformDemoMode>({ on: demoOn(), viewer: await demoViewer() }));

// ---------- sign in ----------
platform.post('/login', zValidator('json', z.object({ email: z.string().email(), password: z.string().min(1).max(200) })), async (c) => {
  const { email, password } = c.req.valid('json');
  const ip = clientIp(c), pair = `${ip}|${email.toLowerCase()}`;
  if (failsByIp.blocked(ip) || failsByPair.blocked(pair)) fail(429, 'Too many wrong tries. Wait a few minutes.');
  const key = email.toLowerCase();
  const before = failsByEmail.count(key);
  if (before >= SLOW_AFTER) await sleep(Math.min(30_000, 1000 * 2 ** (before - SLOW_AFTER)));
  const [a] = await db.select().from(s.platformAdmins).where(eq(s.platformAdmins.email, key));
  if (!a || !a.active || !bcrypt.compareSync(password, a.passwordHash)) {
    failsByIp.hit(ip); failsByPair.hit(pair); failsByEmail.hit(key);
    if (before + 1 === SLOW_AFTER) await audit(c, 'login.suspicious', { meta: { email: key, failures: SLOW_AFTER, window: '1h' } });
    fail(400, 'Wrong email or password');
  }
  if (a!.role === 'viewer' && !demoOn()) fail(403, 'The demo account is switched off');
  const role = a!.role === 'viewer' ? 'viewer' : 'owner';
  const token = await new SignJWT({ kind: 'platform', sub: String(a!.id) }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('12h').sign(secret());
  c.set('admin', { id: a!.id, name: a!.name, email: a!.email, role });
  await audit(c, 'login');
  return c.json({ token, admin: { id: a!.id, name: a!.name, email: a!.email, role } });
});

platform.use('*', requirePlatform);
// the demo viewer can look at everything and change nothing: every call that is not a read is refused, whatever the route
platform.use('*', async (c, next) => {
  if (isViewer(c) && c.req.method !== 'GET' && c.req.method !== 'HEAD') fail(403, READ_ONLY);
  await next();
});

// The viewer is a public account, so real people's contact details are masked for it: applicants (except demo applications) and the users of
// restaurants that are not demo restaurants. Real admins' emails and addresses in the audit log are hidden too.
const maskEmail = (e: string | null) => (e ? e.replace(/^([^@]).*(@.*)$/, '$1•••$2') : e);
const maskPhone = (p: string | null) => (p ? p.slice(0, 2) + '••••••' + p.slice(-2) : p);
const forViewer = <T extends { phone: string; email: string; isDemo: boolean }>(c: Context, r: T): T => (isViewer(c) && !r.isDemo ? { ...r, phone: maskPhone(r.phone)!, email: maskEmail(r.email)! } : r);
const EMAILISH = /[^\s@"]+@[^\s@"]+/g;
const IPISH = /\b\d{1,3}(\.\d{1,3}){3}\b/g; // IPv4 in free text; keys named ip / email / phone are hidden whole (IPv6 included)
function scrubMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta ?? {})) {
    if (/email|ip|phone|password/i.test(k)) { out[k] = '(hidden)'; continue; }
    out[k] = typeof v === 'string' ? v.replace(EMAILISH, '(hidden)').replace(IPISH, '(hidden)') : v;
  }
  return out;
}
platform.get('/me', (c) => c.json(c.get('admin')));

// ---------- usage ----------
const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
type Usage = { ordersToday: number; orders7d: number; staffOnDuty: number; tables: number; lastActivity: string | null };

/** Orders today / last 7 days, staff on duty now, tables, latest activity: for one restaurant or all */
async function usage(id?: number): Promise<Map<number, Usage>> {
  const today = startOfDay().toISOString();
  const week = new Date(startOfDay().getTime() - 6 * 86400000).toISOString();
  const rows: any[] = await db.execute(dsql`
    select r.id,
      (select count(*)::int from orders o where o.restaurant_id = r.id and o.created_at >= ${today}::timestamptz) as "ordersToday",
      (select count(*)::int from orders o where o.restaurant_id = r.id and o.created_at >= ${week}::timestamptz) as "orders7d",
      (select count(*)::int from staff st where st.restaurant_id = r.id and st.active and st.on_duty and not st.on_break) as "staffOnDuty",
      (select count(*)::int from tables t where t.restaurant_id = r.id and t.active) as "tables",
      (select max(a.created_at) from activity_log a where a.restaurant_id = r.id) as "lastActivity"
    from restaurants r ${id ? dsql`where r.id = ${id}` : dsql``}`) as any;
  return new Map(rows.map((x) => [x.id, { ordersToday: x.ordersToday, orders7d: x.orders7d, staffOnDuty: x.staffOnDuty, tables: x.tables, lastActivity: x.lastActivity ? new Date(x.lastActivity).toISOString() : null }]));
}
const noUsage: Usage = { ordersToday: 0, orders7d: 0, staffOnDuty: 0, tables: 0, lastActivity: null };

const tenantRow = (r: typeof s.restaurants.$inferSelect) => ({
  id: r.id, name: r.name, slug: r.slug, city: r.city, status: r.status, plan: r.plan, features: r.features, url: tenantUrl(r.slug),
  dns: r.dnsRecordId ? 'active' : 'missing', createdFromRequestId: r.createdFromRequestId, createdAt: r.createdAt,
});
async function tenantOr404(id: number) {
  const [r] = await db.select().from(s.restaurants).where(eq(s.restaurants.id, id));
  if (!r) fail(404, 'Restaurant not found');
  return r!;
}

platform.get('/usage', async (c) => {
  const [rs, u] = await Promise.all([db.select().from(s.restaurants).orderBy(s.restaurants.id), usage()]);
  const tenants = rs.map((r) => ({ id: r.id, slug: r.slug, name: r.name, status: r.status, ...(u.get(r.id) ?? noUsage) }));
  return c.json({ tenants, totals: { ordersToday: tenants.reduce((n, t) => n + t.ordersToday, 0), orders7d: tenants.reduce((n, t) => n + t.orders7d, 0), staffOnDuty: tenants.reduce((n, t) => n + t.staffOnDuty, 0) } });
});

platform.get('/overview', async (c) => {
  const reqs = await db.select({ status: s.tenantRequests.status, n: dsql<number>`count(*)::int` }).from(s.tenantRequests).groupBy(s.tenantRequests.status);
  const rs = await db.select({ status: s.restaurants.status, n: dsql<number>`count(*)::int` }).from(s.restaurants).groupBy(s.restaurants.status);
  const endOfToday = new Date(startOfDay().getTime() + 86400000);
  const due = await db.select().from(s.tenantRequests)
    .where(and(dsql`${s.tenantRequests.followUpAt} < ${endOfToday.toISOString()}::timestamptz`, dsql`${s.tenantRequests.status} not in ('live', 'rejected')`)).orderBy(s.tenantRequests.followUpAt);
  const u = await usage();
  const suspicious = await db.select({ id: s.platformAudit.id, meta: s.platformAudit.meta, createdAt: s.platformAudit.createdAt }).from(s.platformAudit)
    .where(and(eq(s.platformAudit.action, 'login.suspicious'), dsql`${s.platformAudit.createdAt} > now() - interval '24 hours'`)).orderBy(desc(s.platformAudit.id));
  return c.json({
    suspicious,
    requests: Object.fromEntries(REQUEST_STATUSES.map((k) => [k, reqs.find((x) => x.status === k)?.n ?? 0])),
    restaurants: Object.fromEntries((['active', 'suspended', 'deactivated'] as const).map((k) => [k, rs.find((x) => x.status === k)?.n ?? 0])),
    ordersToday: [...u.values()].reduce((n, x) => n + x.ordersToday, 0),
    followUpsDue: due,
  });
});

// ---------- requests ----------
platform.get('/requests', zValidator('query', z.object({ status: z.enum(REQUEST_STATUSES).optional(), q: z.string().max(80).optional() })), async (c) => {
  const { status, q } = c.req.valid('query');
  const like = q ? `%${q.replace(/[%_]/g, '')}%` : null;
  const rows = await db.select().from(s.tenantRequests).where(and(
    status ? eq(s.tenantRequests.status, status) : undefined,
    like ? or(ilike(s.tenantRequests.restaurantName, like), ilike(s.tenantRequests.ownerName, like), ilike(s.tenantRequests.email, like), ilike(s.tenantRequests.phone, like), ilike(s.tenantRequests.city, like), ilike(s.tenantRequests.wantedSlug, like)) : undefined,
  )).orderBy(desc(s.tenantRequests.createdAt)).limit(500);
  return c.json({ requests: rows.map((r) => forViewer(c, r)) });
});

async function requestOr404(id: number) {
  const [r] = await db.select().from(s.tenantRequests).where(eq(s.tenantRequests.id, id));
  if (!r) fail(404, 'Request not found');
  return r!;
}

platform.get('/requests/:id', async (c) => {
  const r = await requestOr404(idParam(c));
  const notes = await db.select({ id: s.requestNotes.id, text: s.requestNotes.text, createdAt: s.requestNotes.createdAt, admin: s.platformAdmins.name })
    .from(s.requestNotes).innerJoin(s.platformAdmins, eq(s.platformAdmins.id, s.requestNotes.adminId)).where(eq(s.requestNotes.requestId, r.id)).orderBy(desc(s.requestNotes.createdAt));
  const restaurant = r.restaurantId ? await db.select().from(s.restaurants).where(eq(s.restaurants.id, r.restaurantId)).then((x) => (x[0] ? tenantRow(x[0]) : null)) : null;
  const slug = r.restaurantId ? null : await slugState(r.wantedSlug, r.id);
  return c.json({ request: forViewer(c, r), notes, restaurant, slug });
});

platform.patch('/requests/:id', zValidator('json', z.object({
  status: z.enum(REQUEST_STATUSES).optional(),
  plan: z.enum(Object.keys(PLANS) as [Plan, ...Plan[]]).nullable().optional(),
  followUpAt: z.string().datetime({ offset: true }).nullable().optional(),
})), async (c) => {
  const r = await requestOr404(idParam(c));
  const v = c.req.valid('json');
  const set: Partial<typeof s.tenantRequests.$inferInsert> = { updatedAt: new Date() };
  if (v.status !== undefined) set.status = v.status;
  if (v.plan !== undefined) set.plan = v.plan;
  if (v.followUpAt !== undefined) set.followUpAt = v.followUpAt ? new Date(v.followUpAt) : null;
  const [x] = await db.update(s.tenantRequests).set(set).where(eq(s.tenantRequests.id, r.id)).returning();
  await audit(c, 'request.update', { requestId: r.id, meta: { ...v, from: r.status } });
  return c.json({ request: x });
});

platform.post('/requests/:id/notes', zValidator('json', z.object({ text: z.string().trim().min(1).max(2000) })), async (c) => {
  const r = await requestOr404(idParam(c));
  const [n] = await db.insert(s.requestNotes).values({ requestId: r.id, adminId: c.get('admin').id, text: c.req.valid('json').text }).returning();
  await db.update(s.tenantRequests).set({ updatedAt: new Date() }).where(eq(s.tenantRequests.id, r.id));
  await audit(c, 'request.note', { requestId: r.id });
  return c.json({ note: { ...n, admin: c.get('admin').name } }, 201);
});

platform.post('/requests/:id/create-restaurant', zValidator('json', z.object({
  template: z.enum(TEMPLATES).default('restaurant'),
  plan: z.enum(Object.keys(PLANS) as [Plan, ...Plan[]]).optional(),
  slug: z.string().trim().toLowerCase().max(30).optional(),
})), async (c) => {
  const req = await requestOr404(idParam(c));
  if (req.restaurantId) fail(409, 'A restaurant was already created for this request');
  if (req.status === 'rejected') fail(400, 'This request was rejected. Move it back first.');
  const v = c.req.valid('json');
  const slug = v.slug ?? req.wantedSlug;
  const plan: Plan = v.plan ?? (req.plan && req.plan in PLANS ? (req.plan as Plan) : 'full');
  const st = await slugState(slug, req.id);
  if (!st.available) fail(409, st.reason === 'taken' ? 'That address is already taken' : st.reason === 'reserved' ? 'That address is reserved' : 'That address is not valid');
  const password = tempPassword();
  const phone = req.phone.replace(/[^0-9+]/g, '');

  // one transaction: restaurant + starter data + owner + link to the request
  const restaurant = await db.transaction(async (tx) => {
    const [r] = await tx.insert(s.restaurants).values({ name: req.restaurantName, city: req.city, slug, plan, features: PLANS[plan], status: 'active', createdFromRequestId: req.id }).returning();
    await applyTemplate(tx, r.id, v.template as TemplateName);
    await tx.insert(s.staff).values({ restaurantId: r.id, name: req.ownerName, phone, email: req.email.toLowerCase(), role: 'owner', passwordHash: bcrypt.hashSync(password, 10) });
    await tx.update(s.tenantRequests).set({ restaurantId: r.id, status: 'building', plan, updatedAt: new Date() }).where(eq(s.tenantRequests.id, req.id));
    return r;
  }).catch((e) => { if ((e as any)?.code === '23505') fail(409, 'That address was just taken'); throw e; });

  // DNS after the commit: a DNS problem never undoes the restaurant (use "Retry DNS" in the panel)
  let dns: 'created' | 'skipped' | 'failed' = 'skipped'; let dnsError: string | undefined;
  try {
    const id = await createDnsRecord(slug);
    if (id) { dns = 'created'; await db.update(s.restaurants).set({ dnsRecordId: id }).where(eq(s.restaurants.id, restaurant.id)); }
  } catch (e) { dns = 'failed'; dnsError = (e as Error).message; console.error('DNS', e); }
  await audit(c, 'restaurant.create', { restaurantId: restaurant.id, requestId: req.id, meta: { slug, plan, template: v.template, dns } });
  return c.json({ restaurant: { id: restaurant.id, name: restaurant.name, slug, plan }, url: tenantUrl(slug), ownerEmail: req.email.toLowerCase(), ownerName: req.ownerName, ownerPhone: phone, tempPassword: password, dns, dnsError }, 201);
});

// ---------- restaurants ----------
platform.get('/tenants', async (c) => {
  const [rs, u] = await Promise.all([db.select().from(s.restaurants).orderBy(s.restaurants.id), usage()]);
  return c.json({ tenants: rs.map((r) => ({ ...tenantRow(r), usage: u.get(r.id) ?? noUsage })) });
});

platform.get('/tenants/:id', async (c) => {
  const r = await tenantOr404(idParam(c));
  const u = await usage(r.id);
  const [{ users }] = await db.select({ users: dsql<number>`count(*)::int` }).from(s.staff).where(eq(s.staff.restaurantId, r.id));
  return c.json({ tenant: { ...tenantRow(r), usage: u.get(r.id) ?? noUsage, users } });
});

const changed = (id: number) => clearTenantCache(id); // takes effect on the next request, not after the 60 s cache

platform.patch('/tenants/:id', zValidator('json', z.object({
  name: z.string().trim().min(2).max(80).optional(), plan: z.enum(Object.keys(PLANS) as [Plan, ...Plan[]]).optional(),
})), async (c) => {
  const r = await tenantOr404(idParam(c));
  const v = c.req.valid('json');
  const set: Partial<typeof s.restaurants.$inferInsert> = {};
  if (v.name) set.name = v.name;
  if (v.plan) { set.plan = v.plan; set.features = PLANS[v.plan]; } // a plan is a feature set: switching plan applies it
  if (!Object.keys(set).length) fail(400, 'Nothing to change');
  const [x] = await db.update(s.restaurants).set(set).where(eq(s.restaurants.id, r.id)).returning();
  changed(r.id);
  await audit(c, 'restaurant.update', { restaurantId: r.id, meta: { ...v, from: { name: r.name, plan: r.plan } } });
  return c.json({ tenant: tenantRow(x) });
});

platform.patch('/tenants/:id/features', zValidator('json', z.object(Object.fromEntries(FEATURES.map((f) => [f, z.boolean().optional()]))).strict()), async (c) => {
  const r = await tenantOr404(idParam(c));
  const v = c.req.valid('json') as Partial<Record<(typeof FEATURES)[number], boolean>>;
  const features = { ...r.features, ...Object.fromEntries(Object.entries(v).filter(([, b]) => typeof b === 'boolean')) };
  const [x] = await db.update(s.restaurants).set({ features }).where(eq(s.restaurants.id, r.id)).returning();
  changed(r.id);
  await audit(c, 'restaurant.features', { restaurantId: r.id, meta: { changes: v } });
  return c.json({ tenant: tenantRow(x) });
});

platform.patch('/tenants/:id/status', zValidator('json', z.object({ status: z.enum(['active', 'suspended', 'deactivated']) })), async (c) => {
  const r = await tenantOr404(idParam(c));
  const { status } = c.req.valid('json');
  const [x] = await db.update(s.restaurants).set({ status }).where(eq(s.restaurants.id, r.id)).returning();
  changed(r.id);
  await audit(c, 'restaurant.status', { restaurantId: r.id, meta: { from: r.status, to: status } });
  return c.json({ tenant: tenantRow(x) });
});

platform.post('/tenants/:id/dns/retry', async (c) => {
  const r = await tenantOr404(idParam(c));
  if (r.dnsRecordId) return c.json({ dns: 'created', tenant: tenantRow(r) });
  let dns: 'created' | 'skipped' | 'failed' = 'skipped'; let error: string | undefined; let row = r;
  try {
    const id = await createDnsRecord(r.slug);
    if (id) { dns = 'created'; [row] = await db.update(s.restaurants).set({ dnsRecordId: id }).where(eq(s.restaurants.id, r.id)).returning(); }
  } catch (e) { dns = 'failed'; error = (e as Error).message; }
  await audit(c, 'restaurant.dns.retry', { restaurantId: r.id, meta: { result: dns, error } });
  return c.json({ dns, error, tenant: tenantRow(row) });
});

// ---------- a restaurant's users ----------
const userRow = (x: typeof s.staff.$inferSelect) => ({ id: x.id, name: x.name, email: x.email, phone: x.phone, role: x.role, active: x.active, onDuty: x.onDuty });

platform.get('/tenants/:id/users', async (c) => {
  const r = await tenantOr404(idParam(c));
  const rows = await db.select().from(s.staff).where(eq(s.staff.restaurantId, r.id)).orderBy(s.staff.id);
  const mask = isViewer(c) && !isDemoSlug(r.slug); // the demo restaurants' sign-ins are public anyway
  return c.json({ users: rows.map(userRow).map((u) => (mask ? { ...u, email: maskEmail(u.email), phone: maskPhone(u.phone)! } : u)) });
});

platform.post('/tenants/:id/users', zValidator('json', z.object({
  name: z.string().trim().min(2).max(80), email: z.string().trim().toLowerCase().email().max(120),
  phone: z.string().trim().min(8).max(15).regex(/^[0-9+ -]+$/), role: z.enum(['owner', 'manager', 'admin']),
})), async (c) => {
  const r = await tenantOr404(idParam(c));
  const v = c.req.valid('json');
  const phone = v.phone.replace(/[^0-9+]/g, '');
  const dupe = await db.select({ id: s.staff.id }).from(s.staff).where(and(eq(s.staff.restaurantId, r.id), or(eq(s.staff.email, v.email), eq(s.staff.phone, phone))));
  if (dupe.length) fail(409, 'That email or phone is already used in this restaurant');
  const password = tempPassword();
  const [x] = await db.insert(s.staff).values({ restaurantId: r.id, name: v.name, email: v.email, phone, role: v.role, passwordHash: bcrypt.hashSync(password, 10) }).returning();
  await audit(c, 'user.create', { restaurantId: r.id, meta: { userId: x.id, role: v.role, email: v.email } });
  return c.json({ user: userRow(x), tempPassword: password }, 201);
});

async function userOr404(c: Context, rid: number) {
  const [x] = await db.select().from(s.staff).where(and(eq(s.staff.id, idParam(c, 'uid')), eq(s.staff.restaurantId, rid)));
  if (!x) fail(404, 'User not found');
  return x!;
}

platform.post('/tenants/:id/users/:uid/reset-password', async (c) => {
  const r = await tenantOr404(idParam(c));
  const x = await userOr404(c, r.id);
  if (!x.email || !['owner', 'manager', 'admin'].includes(x.role)) fail(400, 'Only owner, manager and admin accounts have a password');
  const password = tempPassword();
  await db.update(s.staff).set({ passwordHash: bcrypt.hashSync(password, 10) }).where(eq(s.staff.id, x.id));
  await audit(c, 'user.reset-password', { restaurantId: r.id, meta: { userId: x.id } });
  return c.json({ user: userRow(x), tempPassword: password });
});

platform.patch('/tenants/:id/users/:uid', zValidator('json', z.object({ active: z.boolean() })), async (c) => {
  const r = await tenantOr404(idParam(c));
  const x = await userOr404(c, r.id);
  const { active } = c.req.valid('json');
  const [y] = await db.update(s.staff).set({ active }).where(eq(s.staff.id, x.id)).returning();
  await audit(c, active ? 'user.enable' : 'user.disable', { restaurantId: r.id, meta: { userId: x.id } });
  return c.json({ user: userRow(y) });
});

// ---------- audit ----------
platform.get('/audit', zValidator('query', z.object({
  restaurantId: z.coerce.number().int().optional(), requestId: z.coerce.number().int().optional(), action: z.string().max(60).optional(), limit: z.coerce.number().int().min(1).max(500).default(100),
})), async (c) => {
  const q = c.req.valid('query');
  const rows = await db.select({ id: s.platformAudit.id, action: s.platformAudit.action, restaurantId: s.platformAudit.restaurantId, requestId: s.platformAudit.requestId, meta: s.platformAudit.meta, createdAt: s.platformAudit.createdAt, admin: s.platformAdmins.name, slug: s.restaurants.slug })
    .from(s.platformAudit).leftJoin(s.platformAdmins, eq(s.platformAdmins.id, s.platformAudit.adminId)).leftJoin(s.restaurants, eq(s.restaurants.id, s.platformAudit.restaurantId))
    .where(and(q.restaurantId ? eq(s.platformAudit.restaurantId, q.restaurantId) : undefined, q.requestId ? eq(s.platformAudit.requestId, q.requestId) : undefined, q.action ? ilike(s.platformAudit.action, q.action.replace(/[%_]/g, '') + '%') : undefined))
    .orderBy(desc(s.platformAudit.id)).limit(q.limit);
  if (!isViewer(c)) return c.json({ entries: rows });
  const me = c.get('admin').name;
  return c.json({ entries: rows.map((e) => ({ ...e, admin: e.admin && e.admin !== me ? 'Platform team' : e.admin, meta: scrubMeta(e.meta) })) });
});

// ---------- look & website: theme, design tokens, landing content, pictures ----------
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { THEMES, brandingInput, landingInput, type LookResult, type UploadResult } from '@dineos/shared';
import { deleteUpload, isForeignUpload, saveUpload, UploadError } from '../lib/uploads.js';
import { platformJwtSecret } from '../lib/secrets.js';

/** Which screens each theme / restaurant replaces. Generated by scripts/ui-manifest.mjs from apps/web/src/ui. */
function uiManifest(): { themes: Record<string, string[]>; tenants: Record<string, string[]> } {
  try { return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'generated', 'ui-manifest.json'), 'utf8')); } catch { return { themes: {}, tenants: {} }; }
}
const lookOf = (r: typeof s.restaurants.$inferSelect): LookResult => {
  const m = uiManifest();
  return {
    theme: THEMES.includes(r.theme as (typeof THEMES)[number]) ? (r.theme as (typeof THEMES)[number]) : 'base', branding: r.branding, landing: r.landing, url: tenantUrl(r.slug),
    overrides: m.tenants[r.slug] ?? [], themes: [{ name: 'base', screens: [] }, ...THEMES.filter((t) => t !== 'base').map((t) => ({ name: t, screens: m.themes[t] ?? [] }))],
  };
};

platform.get('/tenants/:id/look', async (c) => c.json(lookOf(await tenantOr404(idParam(c)))));

/** Sent parts replace the stored ones (branding and landing are replaced whole, so leaving a field out clears it) */
platform.patch('/tenants/:id/look', zValidator('json', z.object({ theme: z.enum(THEMES).optional(), branding: brandingInput.optional(), landing: landingInput.optional() })), async (c) => {
  const r = await tenantOr404(idParam(c));
  const v = c.req.valid('json');
  if ([v.branding?.logoUrl, v.landing?.heroImage, ...(v.landing?.gallery ?? [])].some((u) => isForeignUpload(r.id, u))) fail(400, 'A picture belongs to another restaurant');
  const set: Partial<typeof s.restaurants.$inferInsert> = {};
  if (v.theme) set.theme = v.theme;
  if (v.branding) set.branding = v.branding;
  if (v.landing) set.landing = v.landing;
  if (!Object.keys(set).length) fail(400, 'Nothing to change');
  const [x] = await db.update(s.restaurants).set(set).where(eq(s.restaurants.id, r.id)).returning();
  changed(r.id);
  await audit(c, 'restaurant.look', { restaurantId: r.id, meta: { changed: Object.keys(set), theme: v.theme } });
  return c.json(lookOf(x));
});

/** Delete one picture of the chosen restaurant (never another's: the folder comes from the restaurant id in the address) */
platform.delete('/tenants/:id/upload/:file', async (c) => {
  const r = await tenantOr404(idParam(c));
  if (!(await deleteUpload(r.id, c.req.param('file')))) fail(404, 'Picture not found');
  await audit(c, 'restaurant.upload.delete', { restaurantId: r.id, meta: { file: c.req.param('file') } });
  return c.json({ ok: true });
});

/** Upload a picture for a restaurant (logo, hero, gallery): multipart form field "file" */
platform.post('/tenants/:id/upload', async (c) => {
  const r = await tenantOr404(idParam(c));
  const body = await c.req.parseBody();
  let url: string;
  try { url = await saveUpload(r.id, body['file']); } catch (e) { if (e instanceof UploadError) fail(e.status, e.message); throw e; }
  await audit(c, 'restaurant.upload', { restaurantId: r.id, meta: { url } });
  return c.json({ url } satisfies UploadResult, 201);
});
