import type { TemplateName } from '@dineos/shared';
import { schema as s } from '../db/client.js';
import { token } from './util.js';

type Shape = 'round' | 'square' | 'long';
type Dish = [name: string, category: string, station: string, rupees: number, veg: boolean, prepMinutes: number];
type Template = { areas: string[]; stations: string[]; tables: [code: string, area: string, seats: number, shape: Shape][]; categories: string[]; dishes: Dish[] };

const tables = (area: string, prefix: string, n: number, seats: (i: number) => number, shape: Shape, from = 1): Template['tables'] =>
  Array.from({ length: n }, (_, i) => [prefix + (from + i), area, seats(i), shape]);

const TEMPLATES: Record<TemplateName, Template> = {
  restaurant: {
    areas: ['Main hall', 'Terrace'],
    stations: ['Kitchen', 'Tandoor', 'Bar'],
    tables: [...tables('Main hall', 'T', 6, (i) => (i % 3 === 2 ? 2 : 4), 'square'), ...tables('Terrace', 'T', 4, () => 4, 'round', 7)],
    categories: ['Starters', 'Main course', 'Breads', 'Desserts', 'Drinks'],
    dishes: [
      ['Paneer Tikka', 'Starters', 'Tandoor', 260, true, 15], ['Chicken Tikka', 'Starters', 'Tandoor', 300, false, 18],
      ['Dal Makhani', 'Main course', 'Kitchen', 240, true, 15], ['Butter Chicken', 'Main course', 'Kitchen', 340, false, 20],
      ['Veg Biryani', 'Main course', 'Kitchen', 260, true, 22], ['Butter Naan', 'Breads', 'Tandoor', 50, true, 8],
      ['Garlic Naan', 'Breads', 'Tandoor', 60, true, 8], ['Gulab Jamun', 'Desserts', 'Kitchen', 90, true, 5],
      ['Sweet Lassi', 'Drinks', 'Bar', 90, true, 3], ['Fresh Lime Soda', 'Drinks', 'Bar', 80, true, 3],
    ],
  },
  cafe: {
    areas: ['Cafe'],
    stations: ['Coffee bar', 'Kitchen'],
    tables: tables('Cafe', 'C', 6, (i) => (i % 2 ? 2 : 4), 'round'),
    categories: ['Coffee', 'Bites', 'Cold drinks'],
    dishes: [
      ['Cappuccino', 'Coffee', 'Coffee bar', 150, true, 4], ['Latte', 'Coffee', 'Coffee bar', 160, true, 4], ['Cold Coffee', 'Cold drinks', 'Coffee bar', 170, true, 4],
      ['Lemon Iced Tea', 'Cold drinks', 'Coffee bar', 130, true, 3], ['Veg Sandwich', 'Bites', 'Kitchen', 140, true, 8], ['Chicken Sandwich', 'Bites', 'Kitchen', 180, false, 10],
      ['Brownie', 'Bites', 'Kitchen', 120, true, 3],
    ],
  },
  'cloud-kitchen': {
    areas: [],
    stations: ['Hot kitchen', 'Packing'],
    tables: [],
    categories: ['Meals', 'Sides'],
    dishes: [
      ['Chicken Rice Bowl', 'Meals', 'Hot kitchen', 220, false, 15], ['Paneer Wrap', 'Meals', 'Hot kitchen', 180, true, 12], ['Dal Khichdi', 'Meals', 'Hot kitchen', 160, true, 15],
      ['Raita', 'Sides', 'Packing', 40, true, 2], ['Salad Box', 'Sides', 'Packing', 90, true, 5],
    ],
  },
};

/** Any Drizzle db or transaction (only insert is used) */
type Tx = { insert: (t: any) => any };

/**
 * Fills a new restaurant with starter data: floor areas, kitchen stations, a few categories and dishes, and tables with their QR tokens.
 * Call it inside the same transaction that creates the restaurant.
 */
export async function applyTemplate(tx: Tx, restaurantId: number, name: TemplateName) {
  const t = TEMPLATES[name];
  const areaRows: { id: number; name: string }[] = t.areas.length ? await tx.insert(s.areas).values(t.areas.map((n, i) => ({ restaurantId, name: n, sort: i + 1 }))).returning() : [];
  const stationRows: { id: number; name: string }[] = await tx.insert(s.stations).values(t.stations.map((n) => ({ restaurantId, name: n }))).returning();
  const catRows: { id: number; name: string }[] = await tx.insert(s.categories).values(t.categories.map((n, i) => ({ restaurantId, name: n, sort: i }))).returning();
  const by = <T extends { id: number; name: string }>(rows: T[]) => Object.fromEntries(rows.map((r) => [r.name, r.id]));
  const area = by(areaRows), station = by(stationRows), cat = by(catRows);
  if (t.tables.length) await tx.insert(s.tables).values(t.tables.map(([code, a, seats, shape]) => ({ restaurantId, areaId: area[a], code, seats, shape, qrToken: token() })));
  await tx.insert(s.dishes).values(t.dishes.map(([n, c, st, rs, veg, prep]) => ({ restaurantId, name: n, categoryId: cat[c], stationId: station[st], price: rs * 100, veg, prepMinutes: prep, hasSpice: false })));
  return { areas: areaRows.length, stations: stationRows.length, tables: t.tables.length, dishes: t.dishes.length };
}
