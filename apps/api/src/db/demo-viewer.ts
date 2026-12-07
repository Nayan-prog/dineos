import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db, schema as s } from './client.js';

/**
 * Creates or updates the platform panel's public demo account (role viewer: read-only, works only while DEMO_SLUGS is set) from
 * PLATFORM_DEMO_EMAIL / PLATFORM_DEMO_PASSWORD. Refuses to touch an owner account or PLATFORM_ADMIN_EMAIL: the viewer's password is shown
 * on the sign-in page, so it must never be a real admin's. Returns a line to print, or throws with the reason.
 */
export async function upsertDemoViewer(): Promise<string> {
  const email = process.env.PLATFORM_DEMO_EMAIL?.trim().toLowerCase(), password = process.env.PLATFORM_DEMO_PASSWORD ?? '';
  if (!email || !password) throw new Error('Set PLATFORM_DEMO_EMAIL and PLATFORM_DEMO_PASSWORD first.');
  if (password.length < 8) throw new Error('PLATFORM_DEMO_PASSWORD must be at least 8 characters.');
  if (email === process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase()) throw new Error('PLATFORM_DEMO_EMAIL must not be the real admin (PLATFORM_ADMIN_EMAIL): its password is shown publicly.');
  if (password === process.env.PLATFORM_ADMIN_PASSWORD) throw new Error('PLATFORM_DEMO_PASSWORD must not be the real admin password: it is shown publicly.');
  const [existing] = await db.select({ id: s.platformAdmins.id, role: s.platformAdmins.role }).from(s.platformAdmins).where(eq(s.platformAdmins.email, email));
  if (existing && existing.role !== 'viewer') throw new Error(`${email} is a real (owner) platform account. Choose another PLATFORM_DEMO_EMAIL.`);
  const passwordHash = bcrypt.hashSync(password, 10);
  if (existing) await db.update(s.platformAdmins).set({ passwordHash, active: true, name: 'Demo viewer' }).where(eq(s.platformAdmins.id, existing.id));
  else await db.insert(s.platformAdmins).values({ name: 'Demo viewer', email, passwordHash, role: 'viewer' });
  return `Platform demo viewer (read-only) ${existing ? 'updated' : 'created'}: ${email}`;
}
