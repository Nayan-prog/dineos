import { Hono } from 'hono';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { applyInput, isSlug } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';
import { zValidator } from '../lib/validate.js';
import { clientIp, onlyHost, productHost, tenantUrl } from '../lib/hosts.js';
import { limiter } from '../lib/ratelimit.js';
import { slugState } from '../lib/slugs.js';
import { fail } from '../lib/service.js';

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
