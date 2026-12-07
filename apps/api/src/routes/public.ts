import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { applyInput, isSlug, isTheme, type DemoRestaurant } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';
import { zValidator } from '../lib/validate.js';
import { onlyHost, productHost, tenantUrl } from '../lib/hosts.js';
import { clientIp, limiter } from '../lib/ratelimit.js';
import { slugState } from '../lib/slugs.js';
import { fail } from '../lib/service.js';
import { demoSlugs } from '../lib/demo.js';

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
  await db.insert(s.tenantRequests).values({ restaurantName: v.restaurantName, ownerName: v.ownerName, phone: v.phone, email: v.email, city: v.city, wantedSlug: v.wantedSlug, message: v.message });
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

/** "Try the live demo": the restaurants named in DEMO_SLUGS that exist and are active, in that order. Empty list when DEMO_SLUGS is unset. */
publicApi.get('/demos', async (c) => {
  const slugs = demoSlugs();
  if (!slugs.length) return c.json<DemoRestaurant[]>([]);
  const rows = await db.select({ slug: s.restaurants.slug, name: s.restaurants.name, theme: s.restaurants.theme, city: s.restaurants.city }).from(s.restaurants)
    .where(and(inArray(s.restaurants.slug, slugs), eq(s.restaurants.status, 'active')));
  const list = rows.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug))
    .map((r): DemoRestaurant => ({ slug: r.slug, name: r.name, theme: isTheme(r.theme) ? r.theme : 'base', city: r.city, url: tenantUrl(r.slug) }));
  return c.json(list);
});
