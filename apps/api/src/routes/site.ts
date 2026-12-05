import { Hono } from 'hono';
import { and, asc, eq } from 'drizzle-orm';
import type { MenuList } from '@dineos/shared';
import { db, schema as s } from '../db/client.js';
import { reply } from '../lib/util.js';
import { rid } from '../lib/tenant.js';

/** The restaurant's public website data: no sign-in. (The tenant itself is GET /api/tenant.) */
export const site = new Hono();

/** The menu as guests and visitors see it: categories with their dishes, unavailable dishes left out, empty categories left out */
site.get('/menu', async (c) => {
  const cats = await db.select().from(s.categories).where(eq(s.categories.restaurantId, rid(c))).orderBy(asc(s.categories.sort));
  const ds = await db.select().from(s.dishes).where(and(eq(s.dishes.restaurantId, rid(c)), eq(s.dishes.available, true))).orderBy(asc(s.dishes.name));
  const menu = cats.map((k) => ({ ...k, dishes: ds.filter((d) => d.categoryId === k.id) })).filter((k) => k.dishes.length > 0);
  return reply<MenuList>(c, menu);
});
