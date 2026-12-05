import { and, eq, ne } from 'drizzle-orm';
import { slugProblem } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';

export type SlugState = { available: boolean; reason: 'invalid' | 'reserved' | 'taken' | null };

/** Can this address part be used for a new restaurant? Checks the rules, the reserved list, restaurants and open requests. */
export async function slugState(slug: string, ignoreRequestId?: number): Promise<SlugState> {
  const p = slugProblem(slug);
  if (p) return { available: false, reason: p };
  const [r] = await db.select({ id: s.restaurants.id }).from(s.restaurants).where(eq(s.restaurants.slug, slug));
  if (r) return { available: false, reason: 'taken' };
  const open = await db.select({ id: s.tenantRequests.id }).from(s.tenantRequests)
    .where(and(eq(s.tenantRequests.wantedSlug, slug), ne(s.tenantRequests.status, 'rejected'), ...(ignoreRequestId ? [ne(s.tenantRequests.id, ignoreRequestId)] : [])));
  if (open.length) return { available: false, reason: 'taken' };
  return { available: true, reason: null };
}
