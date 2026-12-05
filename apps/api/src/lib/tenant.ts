import type { Context, Next } from 'hono';
import { eq } from 'drizzle-orm';
import { isSlug, isTheme, type Branding, type Feature, type Features, type LandingContent, type Theme } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';
import { hostOf as hostOfRaw, platformHost, productHost, tenantSuffix } from './hosts.js';

export type Tenant = { id: number; slug: string; name: string; plan: string; status: 'active' | 'suspended' | 'deactivated'; features: Features; branding: Branding; theme: Theme; landing: LandingContent; city: string; address: string };

declare module 'hono' {
  interface ContextVariableMap { tenant: Tenant }
}

const suffix = tenantSuffix;
export const hostOf = hostOfRaw;

const TTL = Number(process.env.TENANT_CACHE_MS ?? 60_000); // 60 s; the smoke test shortens it
const cache = new Map<string, { at: number; tenant: Tenant }>();

/** Forget cached lookups for one restaurant (call after changing its status, features or domains). */
export function clearTenantCache(id?: number) {
  if (id === undefined) { cache.clear(); return; }
  for (const [h, v] of cache) if (v.tenant.id === id) cache.delete(h);
}

async function lookup(host: string): Promise<Tenant | null> {
  // the product site and the platform panel are not restaurants
  if (host === productHost() || host === platformHost()) return null;
  const sfx = suffix();
  let row: typeof s.restaurants.$inferSelect | undefined;
  if (host.endsWith(sfx) && host.length > sfx.length) {
    const slug = host.slice(0, -sfx.length);
    if (!isSlug(slug)) return null;
    [row] = await db.select().from(s.restaurants).where(eq(s.restaurants.slug, slug));
  } else {
    [row] = await db.select({ r: s.restaurants }).from(s.tenantDomains).innerJoin(s.restaurants, eq(s.restaurants.id, s.tenantDomains.restaurantId)).where(eq(s.tenantDomains.domain, host)).then((x) => x.map((y) => y.r));
  }
  // local development only: an address we do not know (a LAN IP from a phone) opens DEV_DEFAULT_SLUG. Never in production.
  const dev = process.env.DEV_DEFAULT_SLUG;
  if (!row && dev && process.env.NODE_ENV !== 'production' && !host.endsWith(sfx) && isSlug(dev)) {
    [row] = await db.select().from(s.restaurants).where(eq(s.restaurants.slug, dev));
  }
  return row ? { id: row.id, slug: row.slug, name: row.name, plan: row.plan, status: row.status, features: row.features, branding: row.branding, theme: isTheme(row.theme) ? row.theme : 'base', landing: row.landing, city: row.city, address: row.address } : null;
}

/** The restaurant behind a Host header (cached for 60 s), or null. */
export async function tenantForHost(rawHost: string | undefined | null): Promise<Tenant | null> {
  const host = hostOf(rawHost);
  if (!host) return null;
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < TTL) return hit.tenant;
  const tenant = await lookup(host);
  if (tenant) cache.set(host, { at: Date.now(), tenant }); else cache.delete(host);
  return tenant;
}

/** Puts the restaurant for this request's host on the context. 404 if the address is unknown, 403 if it is paused. */
export async function resolveTenant(c: Context, next: Next) {
  const tenant = await tenantForHost(c.req.header('host'));
  if (!tenant) return c.json({ error: 'Restaurant not found' }, 404);
  if (tenant.status !== 'active') return c.json({ error: 'This restaurant is paused', code: 'PAUSED' }, 403);
  c.set('tenant', tenant);
  await next();
}

/** The restaurant id for this request, taken from the address (never from the token alone). */
export const rid = (c: Context) => c.get('tenant').id;

/** Route guard: the restaurant must have this feature switched on. */
export const requireFeature = (f: Feature) => async (c: Context, next: Next) => {
  if (!c.get('tenant').features[f]) return c.json({ error: 'Not enabled for this restaurant', code: 'FEATURE_OFF' }, 403);
  await next();
};
