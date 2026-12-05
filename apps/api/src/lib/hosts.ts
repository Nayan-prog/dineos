import type { Context, Next } from 'hono';

/** Host header without the port, lowercase */
export const hostOf = (raw: string | undefined | null) => (raw ?? '').split(':')[0].trim().toLowerCase();

/** The DineOS product site (Apply form). Not a restaurant. */
export const productHost = () => (process.env.PRODUCT_HOST ?? 'dineos.scaleagee.com').toLowerCase();
/** Our own platform panel. Not a restaurant. */
export const platformHost = () => (process.env.PLATFORM_HOST ?? 'platform-dineos.scaleagee.com').toLowerCase();
/** <slug>-dineos.scaleagee.com (local: -dineos.localhost) */
export const tenantSuffix = () => (process.env.TENANT_SUFFIX ?? '-dineos.scaleagee.com').toLowerCase();

/** The public address of a restaurant, e.g. https://cafe-dineos.scaleagee.com */
export const tenantUrl = (slug: string) => {
  const sfx = tenantSuffix();
  const local = sfx.endsWith('.localhost');
  return `${local ? 'http' : 'https'}://${slug}${sfx}${local ? ':5173' : ''}`;
};

/** Route guard: the route answers only on this host, on any other host it does not exist. */
export const onlyHost = (which: () => string) => async (c: Context, next: Next) => {
  if (hostOf(c.req.header('host')) !== which()) return c.json({ error: 'Not found' }, 404);
  await next();
};

/** Caller's address for rate limits. Behind nginx, X-Real-IP is set by the proxy (the client cannot choose it). */
export const clientIp = (c: Context) => c.req.header('x-real-ip') || (c.env as any)?.incoming?.socket?.remoteAddress || 'unknown';
