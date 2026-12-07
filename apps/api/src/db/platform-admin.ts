/**
 * Creates (or resets the password of) a platform admin from PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_PASSWORD. Safe to run twice.
 *   pnpm --filter @dineos/api platform:admin
 * Use it on an existing database (the seed only runs on an empty one).
 */
import bcrypt from 'bcryptjs';
import { db, sql, schema as s } from './client.js';

const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase(), password = process.env.PLATFORM_ADMIN_PASSWORD;
if (!email || !password || password.length < 8) {
  console.error('Set PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD (at least 8 characters) in .env first.');
  await sql.end(); process.exit(1);
}
if (email === process.env.PLATFORM_DEMO_EMAIL?.trim().toLowerCase()) {
  console.error('PLATFORM_ADMIN_EMAIL must not be the demo viewer (PLATFORM_DEMO_EMAIL).');
  await sql.end(); process.exit(1);
}
// a real admin is always role owner
await db.insert(s.platformAdmins).values({ name: 'Platform admin', email, passwordHash: bcrypt.hashSync(password, 10), role: 'owner' })
  .onConflictDoUpdate({ target: s.platformAdmins.email, set: { passwordHash: bcrypt.hashSync(password, 10), active: true, role: 'owner' } });
console.log(`Platform admin ready: ${email}`);
await sql.end();
