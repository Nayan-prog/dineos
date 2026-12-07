import { Hono } from 'hono';
import { zValidator } from '../lib/validate.js';
import { and, eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { loginInput, pinLoginInput, type LoginResult, type Me, type MeResponse, type SessionOk } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';
import { requireStaff, sign } from '../lib/auth.js';
import { fail } from '../lib/service.js';
import { rid } from '../lib/tenant.js';
import { reply } from '../lib/util.js';

export const auth = new Hono();

const publicStaff = (x: typeof s.staff.$inferSelect): Me => ({ id: x.id, name: x.name, role: x.role, phone: x.phone, email: x.email, stationId: x.stationId, areaId: x.areaId, maxParallel: x.maxParallel, onBreak: x.onBreak, restaurantId: x.restaurantId });

async function issue(x: typeof s.staff.$inferSelect): Promise<LoginResult> {
  const t = await sign({ kind: 'staff', sub: x.id, rid: x.restaurantId, role: x.role, name: x.name });
  return { token: t, staff: publicStaff(x) };
}

// Staff accounts belong to one restaurant: sign-in only looks at the restaurant of the address you are on.
// (New restaurants are created from the platform panel, so there is no public sign-up here.)

/** Owner, manager, admin: email + password */
auth.post('/login', zValidator('json', loginInput), async (c) => {
  const { email, password } = c.req.valid('json');
  const [x] = await db.select().from(s.staff).where(and(eq(s.staff.restaurantId, rid(c)), eq(s.staff.email, email.toLowerCase()), eq(s.staff.active, true)));
  if (!x?.passwordHash || !bcrypt.compareSync(password, x.passwordHash)) fail(400, 'Email or password is wrong');
  return reply<LoginResult>(c, await issue(x));
});

/** Waiters and chefs: phone + PIN */
auth.post('/pin', zValidator('json', pinLoginInput), async (c) => {
  const { phone, pin } = c.req.valid('json');
  const [x] = await db.select().from(s.staff).where(and(eq(s.staff.restaurantId, rid(c)), eq(s.staff.phone, phone), eq(s.staff.active, true)));
  if (!x?.pinHash || !bcrypt.compareSync(pin, x.pinHash)) fail(400, 'Phone number or PIN is wrong');
  await db.update(s.staff).set({ onDuty: true }).where(eq(s.staff.id, x.id));
  return reply<LoginResult>(c, await issue(x));
});

auth.get('/me', requireStaff(), async (c) => {
  const [x] = await db.select().from(s.staff).where(and(eq(s.staff.id, c.get('staff').sub), eq(s.staff.restaurantId, rid(c))));
  if (!x) fail(404, 'Account not found');
  const [r] = await db.select().from(s.restaurants).where(eq(s.restaurants.id, rid(c)));
  return reply<MeResponse>(c, { staff: publicStaff(x), restaurant: { id: r.id, name: r.name, city: r.city, slug: r.slug } });
});

auth.post('/logout', requireStaff(), async (c) => {
  const me = c.get('staff');
  if (me.role === 'waiter' || me.role === 'chef') await db.update(s.staff).set({ onDuty: false }).where(eq(s.staff.id, me.sub));
  return reply<SessionOk>(c, { ok: true });
});
