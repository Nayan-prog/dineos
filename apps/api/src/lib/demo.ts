import { and, eq, isNull, lt } from 'drizzle-orm';
import { db, schema as s } from '../db/client.js';

/**
 * Demo mode: ONE switch, the server env DEMO_SLUGS=demo,xyz,testcafe (comma list of restaurant addresses). Empty or unset = off everywhere.
 * While it is on:
 *   - those restaurants report `demo: true` from /api/tenant, so their forms show "Fill with demo data" (other restaurants never do)
 *   - the product site lists them under "Try the live demo" and its forms show the fill links (/api/public/demo-mode)
 *   - the platform panel offers the read-only demo viewer (PLATFORM_DEMO_EMAIL / PLATFORM_DEMO_PASSWORD) and its fill links (/api/platform/demo-mode)
 *   - applications sent with demo data are tagged is_demo and deleted after 24 h (purgeDemoRequests, hourly)
 */
export const demoSlugs = (): string[] => [...new Set((process.env.DEMO_SLUGS ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))];
export const demoOn = () => demoSlugs().length > 0;
export const isDemoSlug = (slug: string) => demoSlugs().includes(slug.toLowerCase());

/**
 * The public read-only panel account, or null. Published on the panel's sign-in page, so it is only handed out when demo mode is on AND the
 * account in the database really is a viewer: a PLATFORM_DEMO_EMAIL that points at an owner (or at PLATFORM_ADMIN_EMAIL) is never published.
 */
let viewerCache: { at: number; ok: boolean; email: string } | null = null;
export async function demoViewer(): Promise<{ email: string; password: string } | null> {
  const email = process.env.PLATFORM_DEMO_EMAIL?.trim().toLowerCase(), password = process.env.PLATFORM_DEMO_PASSWORD ?? '';
  if (!demoOn() || !email || !password) return null;
  if (email === process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase()) return null;
  if (!viewerCache || viewerCache.email !== email || Date.now() - viewerCache.at > 30_000) {
    const [a] = await db.select({ role: s.platformAdmins.role, active: s.platformAdmins.active }).from(s.platformAdmins).where(eq(s.platformAdmins.email, email));
    const ok = !!a && a.role === 'viewer' && a.active;
    if (a && a.role !== 'viewer') console.warn(`[demo] PLATFORM_DEMO_EMAIL ${email} belongs to a non-viewer account: not offered on the sign-in page`);
    viewerCache = { at: Date.now(), ok, email };
  }
  return viewerCache.ok ? { email, password } : null;
}
/** Forget the cached viewer check (after the viewer account changes) */
export const forgetDemoViewer = () => { viewerCache = null; };

/** Demo applications older than 24 h are deleted (their notes go with them), which frees their addresses. Requests that became a restaurant stay. */
export async function purgeDemoRequests(olderThanMs = 24 * 60 * 60 * 1000): Promise<number> {
  const gone = await db.delete(s.tenantRequests)
    .where(and(eq(s.tenantRequests.isDemo, true), isNull(s.tenantRequests.restaurantId), lt(s.tenantRequests.createdAt, new Date(Date.now() - olderThanMs))))
    .returning({ id: s.tenantRequests.id });
  if (gone.length) console.log(`[demo] deleted ${gone.length} demo application(s) older than 24 h`);
  return gone.length;
}
