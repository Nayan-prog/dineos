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

/** Our platform panel's address, e.g. https://platform-dineos.scaleagee.com (local: http://platform-dineos.localhost:5174) */
export const platformUrl = () => {
  const local = tenantSuffix().endsWith('.localhost');
  return `${local ? 'http' : 'https'}://${platformHost()}${local ? ':5174' : ''}`;
};

/** Route guard: the route answers only on this host, on any other host it does not exist. */
export const onlyHost = (which: () => string) => async (c: Context, next: Next) => {
  if (hostOf(c.req.header('host')) !== which()) return c.json({ error: 'Not found' }, 404);
  await next();
};

