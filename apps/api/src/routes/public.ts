import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq, inArray, sql as dsql } from 'drizzle-orm';
import { applyInput, isSlug, isTheme, type DemoMode, type DemoRestaurant } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';
import { zValidator } from '../lib/validate.js';
import { onlyHost, platformUrl, productHost, tenantUrl } from '../lib/hosts.js';
import { clientIp, limiter } from '../lib/ratelimit.js';
import { slugState } from '../lib/slugs.js';
import { fail } from '../lib/service.js';
import { demoOn, demoSlugs, demoViewer } from '../lib/demo.js';

/** The DineOS product site's API. Answers only on PRODUCT_HOST (dineos.scaleagee.com); anywhere else it does not exist. */
export const publicApi = new Hono();
publicApi.use('*', onlyHost(productHost));

const applyLimit = limiter(Number(process.env.APPLY_LIMIT ?? 5), 60 * 60 * 1000); // 5 applications per address per hour
const lookupLimit = limiter(120, 60 * 1000);

publicApi.get('/slug-available', zValidator('query', z.object({ slug: z.string().max(60).default('') })), async (c) => {
  if (!lookupLimit(clientIp(c))) fail(429, 'Too many tries. Wait a minute.');
  const slug = c.req.valid('query').slug.trim().toLowerCase();
  const st = await slugState(slug);
  return c.json({ available: st.available, reason: st.reason, ...(st.available ? { url: tenantUrl(slug) } : {}) });
});

publicApi.post('/tenant-requests', zValidator('json', applyInput), async (c) => {
  if (!applyLimit(clientIp(c))) fail(429, 'Too many applications from this address. Try again in an hour.');
  const v = c.req.valid('json');
  const st = await slugState(v.wantedSlug);
  if (!st.available) fail(409, st.reason === 'taken' ? 'That address is taken. Choose another.' : st.reason === 'reserved' ? 'That address is reserved. Choose another.' : 'Use letters, numbers and hyphens only.');
  await db.insert(s.tenantRequests).values({ restaurantName: v.restaurantName, ownerName: v.ownerName, phone: v.phone, email: v.email, city: v.city, wantedSlug: v.wantedSlug, message: v.message, isDemo: !!v.demo && demoOn() });
  return c.json({ ok: true }, 201);
});

/** "Find your restaurant": a restaurant code (its address part) -> where to sign in */
publicApi.get('/find', zValidator('query', z.object({ slug: z.string().max(60).default('') })), async (c) => {
  if (!lookupLimit(clientIp(c))) fail(429, 'Too many tries. Wait a minute.');
  const slug = c.req.valid('query').slug.trim().toLowerCase();
  if (!isSlug(slug)) fail(404, 'No restaurant with that code');
  const [r] = await db.select({ slug: s.restaurants.slug, status: s.restaurants.status }).from(s.restaurants).where(eq(s.restaurants.slug, slug));
  if (!r || r.status === 'deactivated') fail(404, 'No restaurant with that code');
  return c.json({ url: tenantUrl(r.slug) });
});

/**
 * Demo mode for the product site: is it on, the demo restaurants (named in DEMO_SLUGS, existing and active, in that order) with a free table's
 * QR link for trying the guest side, and the platform panel when its read-only demo viewer is set up. Off: { on: false, restaurants: [], panel: null }.
 */
publicApi.get('/demo-mode', async (c) => {
  const slugs = demoSlugs();
  if (!slugs.length) return c.json<DemoMode>({ on: false, restaurants: [], panel: null });
  const rows = await db.select({ id: s.restaurants.id, slug: s.restaurants.slug, name: s.restaurants.name, theme: s.restaurants.theme, city: s.restaurants.city }).from(s.restaurants)
    .where(and(inArray(s.restaurants.slug, slugs), eq(s.restaurants.status, 'active')));
  // one free table per restaurant (no session that is still open or billing), lowest code first
  const free = rows.length ? await db.execute(dsql`
    select distinct on (t.restaurant_id) t.restaurant_id as rid, t.qr_token as qr from tables t
    where t.active and t.restaurant_id in (${dsql.join(rows.map((r) => dsql`${r.id}`), dsql`, `)})
      and not exists (select 1 from table_sessions ss where ss.table_id = t.id and ss.status <> 'closed')
    order by t.restaurant_id, length(t.code), t.code`) as unknown as { rid: number; qr: string }[] : [];
  const qr = new Map(free.map((x) => [x.rid, x.qr]));
  const restaurants = rows.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug)).map((r): DemoRestaurant => ({
    slug: r.slug, name: r.name, theme: isTheme(r.theme) ? r.theme : 'base', city: r.city, url: tenantUrl(r.slug), guestUrl: qr.has(r.id) ? `${tenantUrl(r.slug)}/t/${qr.get(r.id)}` : null,
  }));
  return c.json<DemoMode>({ on: true, restaurants, panel: (await demoViewer()) ? { url: platformUrl() } : null });
});
