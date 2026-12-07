/**
 * Demo data: three restaurants with a menu, staff, 14 days of history and a live evening, plus the platform admin and sample requests.
 *   pnpm demo:reset        local only: wipes the database on this computer and loads this (refuses any other address)
 *   pnpm demo:seed-prod    any database (the live demo server), with --remote: only into an EMPTY database, needs DEMO_SEED_CONFIRM=yes,
 *                          never drops anything, and the platform admin must come from PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_PASSWORD.
 * The test seed (seed.ts) is separate and unchanged: the smoke / stale / parity scripts depend on it.
 */
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { PLANS, SPICE, type Branding, type LandingContent } from '@dineos/shared';
import { db, sql, DATABASE_URL, schema as s } from './client.js';

import { upsertDemoViewer } from './demo-viewer.js';
const REMOTE = process.argv.includes('--remote');
const stop = async (msg: string): Promise<never> => { console.error(msg + ' Nothing was changed.'); await sql.end(); process.exit(1); };
const host = new URL(DATABASE_URL).hostname;
const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
if (!REMOTE && !local) await stop(`pnpm demo:reset only runs on a local database (this one is on ${host}). For a server use pnpm demo:seed-prod.`);
if (REMOTE) {
  if (process.env.DEMO_SEED_CONFIRM !== 'yes') await stop(`This loads the demo restaurants into the database on ${host}. Set DEMO_SEED_CONFIRM=yes to confirm.`);
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim(), pass = process.env.PLATFORM_ADMIN_PASSWORD ?? '';
  if (!email || !pass) await stop('Set PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD (there is no default platform admin on a server).');
  if (pass.length < 12 || pass === 'admin12345') await stop('PLATFORM_ADMIN_PASSWORD must be at least 12 characters and not the local demo password.');
}
// an empty database only: nothing here is ever dropped or overwritten
if ((await db.select({ id: s.restaurants.id }).from(s.restaurants).limit(1)).length) await stop(REMOTE ? 'This database already has restaurants: the demo only goes into an empty database.' : 'This database already has restaurants. Run pnpm demo:reset to wipe and rebuild it.');
if (REMOTE && ((await db.select({ id: s.platformAdmins.id }).from(s.platformAdmins).limit(1)).length || (await db.select({ id: s.tenantRequests.id }).from(s.tenantRequests).limit(1)).length)) {
  await stop('This database already has platform admins or requests: the demo only goes into an empty database.');
}

const hash = (p: string) => bcrypt.hashSync(p, REMOTE ? 10 : 8);
const minsAgo = (m: number) => new Date(Date.now() - m * 60000);
const addMins = (d: Date, m: number) => new Date(d.getTime() + m * 60000);
const dayAt = (daysAgo: number, hour: number) => { const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0); return d; };
const chunks = <T,>(a: T[], n = 400) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
/** repeatable "random" numbers: the same demo every time */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A coloured picture with a label, used instead of photos (works offline) */
const art = (label: string, a: string, b: string) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><text x="400" y="320" font-family="sans-serif" font-size="44" fill="rgba(255,255,255,.85)" text-anchor="middle">${label.replace(/&/g, "&amp;")}</text></svg>`);

// ---------- what each restaurant is made of ----------
type Dish = [name: string, category: string, station: string, rupees: number, veg: boolean, prepMinutes: number, options?: string[], spice?: boolean, soldOut?: boolean];
type Person = { name: string; phone: string };
type Config = {
  slug: string; name: string; city: string; address: string; plan: keyof typeof PLANS; theme: 'base' | 'modern' | 'classic'; branding: Branding;
  landing: Omit<LandingContent, 'highlightDishIds'>; highlights: string[];
  areas: { name: string; prefix: string; from: number; n: number; seats: number[]; shape: 'round' | 'square' | 'long' }[];
  stations: string[]; categories: string[]; dishes: Dish[];
  login: { domain: string; password: string; owner: string; manager: string; admin: string };
  waiters: (Person & { area: string })[]; chefs: (Person & { station: string })[];
  customers: string[]; extraDomain?: string; dailyVolume: number;
};

const range = (prefix: string, from: number, n: number) => Array.from({ length: n }, (_, i) => prefix + (from + i));

const CONFIGS: Config[] = [
  {
    slug: 'demo', name: 'Spice Route', city: 'Pune', address: 'FC Road, Pune', plan: 'full', theme: 'base',
    branding: { primary: '#f59e0b', accent: '#fbbf24' },
    landing: {
      heroTitle: 'Spice Route', heroSubtitle: 'Tandoor, curries and biryani, cooked fresh on FC Road',
      about: 'On FC Road since 2014. A big open kitchen with a tandoor, a curry station and a bar, a terrace for the evenings and a menu that keeps regulars coming back. Scan the QR on your table to order and pay without waiting.',
      hours: 'Mon to Fri  12:00 to 23:00\nSat and Sun  11:00 to 23:30', address: 'FC Road, Shivajinagar, Pune 411004', phone: '+91 98765 43210',
      mapLink: 'https://maps.google.com/?q=FC+Road+Pune', social: { instagram: 'https://instagram.com/spiceroute.pune' },
      heroImage: art('Spice Route', '#7c2d12', '#f59e0b'),
      gallery: [art('The tandoor', '#7c2d12', '#ea580c'), art('Terrace evenings', '#1e3a8a', '#6366f1'), art('Butter chicken', '#92400e', '#f59e0b'), art('Dessert bar', '#831843', '#ec4899')],
    },
    highlights: ['Butter Chicken', 'Paneer Tikka', 'Chicken Biryani', 'Gulab Jamun'],
    areas: [
      { name: 'Main hall', prefix: 'T', from: 1, n: 6, seats: [4, 4, 2, 4, 6, 4], shape: 'square' },
      { name: 'Terrace', prefix: 'T', from: 7, n: 4, seats: [4, 2, 4, 2], shape: 'round' },
      { name: 'Private room', prefix: 'P', from: 1, n: 2, seats: [10, 8], shape: 'long' },
    ],
    stations: ['Tandoor', 'Curry', 'Bar'],
    categories: ['Starters', 'Tandoor', 'Main course', 'Biryani & rice', 'Breads', 'Desserts', 'Drinks'],
    dishes: [
      ['Paneer Tikka', 'Starters', 'Tandoor', 280, true, 15, ['No onion', 'Extra mint chutney']], ['Hara Bhara Kabab', 'Starters', 'Tandoor', 240, true, 12],
      ['Chicken 65', 'Starters', 'Curry', 320, false, 14], ['Veg Spring Roll', 'Starters', 'Curry', 200, true, 10, [], false], ['Amritsari Fish Fry', 'Starters', 'Curry', 380, false, 16, [], true, true],
      ['Tandoori Chicken', 'Tandoor', 'Tandoor', 360, false, 20, ['Half', 'Full', 'Extra crispy']], ['Chicken Malai Tikka', 'Tandoor', 'Tandoor', 340, false, 16], ['Seekh Kabab', 'Tandoor', 'Tandoor', 320, false, 15], ['Tandoori Mushroom', 'Tandoor', 'Tandoor', 260, true, 14],
      ['Butter Chicken', 'Main course', 'Curry', 380, false, 15, ['Boneless', 'Less butter']], ['Dal Makhani', 'Main course', 'Curry', 280, true, 12, ['Extra cream']], ['Paneer Butter Masala', 'Main course', 'Curry', 320, true, 14, ['Jain']],
      ['Palak Paneer', 'Main course', 'Curry', 300, true, 13], ['Kadai Chicken', 'Main course', 'Curry', 360, false, 16], ['Mutton Rogan Josh', 'Main course', 'Curry', 460, false, 25],
      ['Veg Biryani', 'Biryani & rice', 'Curry', 300, true, 20, ['Raita on side']], ['Chicken Biryani', 'Biryani & rice', 'Curry', 360, false, 22, ['Raita on side']], ['Mutton Biryani', 'Biryani & rice', 'Curry', 440, false, 28, [], true, true], ['Jeera Rice', 'Biryani & rice', 'Curry', 160, true, 8, [], false],
      ['Butter Naan', 'Breads', 'Tandoor', 60, true, 6, ['Extra butter'], false], ['Garlic Naan', 'Breads', 'Tandoor', 75, true, 6, [], false], ['Tandoori Roti', 'Breads', 'Tandoor', 40, true, 5, [], false], ['Laccha Paratha', 'Breads', 'Tandoor', 70, true, 7, [], false],
      ['Gulab Jamun', 'Desserts', 'Bar', 120, true, 4, [], false], ['Rasmalai', 'Desserts', 'Bar', 150, true, 4, [], false], ['Kulfi Falooda', 'Desserts', 'Bar', 170, true, 5, [], false],
      ['Sweet Lassi', 'Drinks', 'Bar', 110, true, 3, [], false], ['Masala Chai', 'Drinks', 'Bar', 70, true, 4, [], false], ['Fresh Lime Soda', 'Drinks', 'Bar', 90, true, 3, [], false], ['Mango Lassi', 'Drinks', 'Bar', 130, true, 3, [], false],
    ],
    login: { domain: 'spiceroute.in', password: 'demo12345', owner: 'Nayan Patil', manager: 'Kavya Rao', admin: 'Arjun Mehta' },
    waiters: [{ name: 'Priya Sharma', phone: '9811100001', area: 'Main hall' }, { name: 'Rahul Desai', phone: '9811100002', area: 'Terrace' }, { name: 'Neha Kulkarni', phone: '9811100003', area: 'Private room' }],
    chefs: [{ name: 'Ravi Kumar', phone: '9812200001', station: 'Tandoor' }, { name: 'Anita Shah', phone: '9812200002', station: 'Curry' }, { name: 'Imran Shaikh', phone: '9812200003', station: 'Bar' }],
    customers: ['Rohan Joshi', 'Sneha Kulkarni', 'Vikram Singh', 'Pooja Nair', 'Aditya Rao', 'Meera Iyer', 'Karan Malhotra', 'Isha Gupta', 'Sanjay Patil', 'Divya Menon', 'Arvind Shetty', 'Tanvi Deshpande'],
    extraDomain: 'localhost', dailyVolume: 11,
  },
  {
    slug: 'xyz', name: 'Urban Tadka', city: 'Mumbai', address: 'Linking Road, Bandra, Mumbai', plan: 'basic', theme: 'modern',
    branding: { primary: '#8b5cf6', accent: '#c4b5fd', background: '#120d1f', surface: '#1b1430', text: '#f5f3ff', font: 'Poppins', radius: 'lg', density: 'comfortable' },
    landing: {
      heroTitle: 'Street food, grown up', heroSubtitle: 'Chaat, kathi rolls and tandoor plates on Linking Road',
      about: 'Urban Tadka takes the food you grew up eating on Mumbai streets and cooks it properly: crisp chaat, smoky tandoor, rolls made to order. Order from your table, pay when you are done.',
      hours: 'Every day  12:00 to 00:30', address: 'Linking Road, Bandra West, Mumbai 400050', phone: '+91 98200 11223',
      mapLink: 'https://maps.google.com/?q=Linking+Road+Mumbai', social: { instagram: 'https://instagram.com/urbantadka' },
      heroImage: art('Urban Tadka', '#4c1d95', '#8b5cf6'),
      gallery: [art('Pani puri', '#5b21b6', '#a78bfa'), art('Kathi rolls', '#6d28d9', '#c084fc'), art('Tandoor night', '#312e81', '#6366f1'), art('Cutting chai', '#581c87', '#d946ef')],
    },
    highlights: ['Pav Bhaji', 'Achari Paneer Tikka', 'Chicken Kathi Roll', 'Thandai'],
    areas: [
      { name: 'Floor', prefix: 'U', from: 1, n: 6, seats: [4, 2, 4, 4, 6, 2], shape: 'square' },
      { name: 'Rooftop', prefix: 'U', from: 7, n: 4, seats: [4, 4, 2, 6], shape: 'round' },
    ],
    stations: ['Tandoor', 'Kitchen', 'Bar'],
    categories: ['Chaat', 'Tandoor', 'Rolls', 'Mains', 'Desserts', 'Drinks'],
    dishes: [
      ['Pani Puri', 'Chaat', 'Kitchen', 120, true, 5, [], false], ['Sev Puri', 'Chaat', 'Kitchen', 130, true, 5, [], false], ['Dahi Papdi Chaat', 'Chaat', 'Kitchen', 150, true, 6, [], false],
      ['Vada Pav', 'Chaat', 'Kitchen', 80, true, 5, ['Extra chutney']], ['Pav Bhaji', 'Chaat', 'Kitchen', 220, true, 12, ['Extra butter', 'Extra pav']],
      ['Achari Paneer Tikka', 'Tandoor', 'Tandoor', 290, true, 16], ['Tandoori Soya Chaap', 'Tandoor', 'Tandoor', 250, true, 15], ['Tandoori Chicken Wings', 'Tandoor', 'Tandoor', 330, false, 18, ['6 pieces', '10 pieces']],
      ['Afghani Chicken', 'Tandoor', 'Tandoor', 350, false, 18], ['Tandoori Prawns', 'Tandoor', 'Tandoor', 520, false, 18, [], true, true],
      ['Paneer Kathi Roll', 'Rolls', 'Kitchen', 190, true, 10, ['Extra cheese']], ['Chicken Kathi Roll', 'Rolls', 'Kitchen', 220, false, 10, ['Extra cheese']], ['Egg Roll', 'Rolls', 'Kitchen', 170, false, 8], ['Veg Frankie', 'Rolls', 'Kitchen', 160, true, 8],
      ['Dal Tadka', 'Mains', 'Kitchen', 240, true, 12], ['Chicken Tikka Masala', 'Mains', 'Kitchen', 360, false, 16], ['Butter Paneer', 'Mains', 'Kitchen', 310, true, 14], ['Jeera Rice', 'Mains', 'Kitchen', 150, true, 8, [], false], ['Butter Naan', 'Mains', 'Tandoor', 55, true, 6, ['Extra butter'], false],
      ['Jalebi Rabdi', 'Desserts', 'Bar', 160, true, 5, [], false], ['Shahi Tukda', 'Desserts', 'Bar', 150, true, 5, [], false, true],
      ['Masala Soda', 'Drinks', 'Bar', 90, true, 3, [], false], ['Cutting Chai', 'Drinks', 'Bar', 50, true, 4, [], false], ['Thandai', 'Drinks', 'Bar', 130, true, 4, [], false], ['Cold Coffee', 'Drinks', 'Bar', 150, true, 4, [], false],
    ],
    login: { domain: 'urbantadka.in', password: 'xyz12345', owner: 'Zara Khan', manager: 'Dev Patel', admin: 'Maya Iyer' },
    waiters: [{ name: 'Sameer Ali', phone: '9821100001', area: 'Floor' }, { name: 'Tanya Shah', phone: '9821100002', area: 'Floor' }, { name: 'Omkar Jadhav', phone: '9821100003', area: 'Rooftop' }],
    chefs: [{ name: 'Rohit Yadav', phone: '9822200001', station: 'Tandoor' }, { name: 'Lata Pawar', phone: '9822200002', station: 'Kitchen' }, { name: 'Faisal Qureshi', phone: '9822200003', station: 'Bar' }],
    customers: ['Aman Verma', 'Riya Kapoor', 'Nikhil Bhatia', 'Simran Kaur', 'Yash Thakkar', 'Kritika Jain', 'Harsh Mehta', 'Ananya Das', 'Rajat Sethi', 'Mitali Shah'],
    dailyVolume: 9,
  },
  {
    slug: 'testcafe', name: 'Brew & Bite', city: 'Pune', address: 'Lane 5, Koregaon Park, Pune', plan: 'cafe', theme: 'classic',
    branding: { primary: '#b45309', accent: '#d97706', background: '#faf6ef', surface: '#ffffff', text: '#2b2118', font: 'Playfair Display', radius: 'sm', density: 'compact' },
    landing: {
      heroTitle: 'Coffee, slowly', heroSubtitle: 'A quiet cafe in Koregaon Park',
      about: 'Brew & Bite roasts its own beans and bakes every morning. Sit down, order from your table, and stay as long as you like.',
      hours: 'Mon to Sat  08:00 to 22:00\nSun  09:00 to 20:00', address: 'Lane 5, Koregaon Park, Pune 411001', phone: '+91 98900 55667',
      mapLink: 'https://maps.google.com/?q=Koregaon+Park+Pune', social: { instagram: 'https://instagram.com/brewandbite.pune' },
      heroImage: art('Brew & Bite', '#78350f', '#d97706'),
      gallery: [art('Fresh croissants', '#92400e', '#fbbf24'), art('The coffee bar', '#451a03', '#b45309'), art('Courtyard', '#365314', '#84cc16'), art('Cheesecake', '#9d174d', '#f9a8d4')],
    },
    highlights: ['Cappuccino', 'Butter Croissant', 'Paneer Tikka Panini', 'Chocolate Brownie'],
    areas: [
      { name: 'Indoor', prefix: 'C', from: 1, n: 5, seats: [2, 4, 2, 4, 4], shape: 'round' },
      { name: 'Courtyard', prefix: 'C', from: 6, n: 3, seats: [4, 4, 6], shape: 'square' },
    ],
    stations: ['Coffee bar', 'Kitchen', 'Bakery'],
    categories: ['Coffee', 'Cold drinks', 'Breakfast', 'Sandwiches & bites', 'Bakery'],
    dishes: [
      ['Espresso', 'Coffee', 'Coffee bar', 110, true, 3, ['Double shot'], false], ['Cappuccino', 'Coffee', 'Coffee bar', 160, true, 4, ['Oat milk', 'Extra shot'], false], ['Latte', 'Coffee', 'Coffee bar', 170, true, 4, ['Oat milk', 'Extra shot'], false],
      ['Filter Coffee', 'Coffee', 'Coffee bar', 90, true, 4, [], false], ['Flat White', 'Coffee', 'Coffee bar', 180, true, 4, [], false], ['Masala Chai', 'Coffee', 'Coffee bar', 80, true, 4, [], false],
      ['Cold Coffee', 'Cold drinks', 'Coffee bar', 170, true, 4, [], false], ['Iced Americano', 'Cold drinks', 'Coffee bar', 150, true, 3, [], false], ['Chocolate Shake', 'Cold drinks', 'Coffee bar', 190, true, 5, [], false],
      ['Mango Smoothie', 'Cold drinks', 'Coffee bar', 180, true, 5, [], false], ['Lemon Iced Tea', 'Cold drinks', 'Coffee bar', 140, true, 3, [], false],
      ['Masala Omelette', 'Breakfast', 'Kitchen', 140, false, 8, ['Extra cheese']], ['Poha', 'Breakfast', 'Kitchen', 100, true, 6, [], false], ['Avocado Toast', 'Breakfast', 'Kitchen', 240, true, 8, [], false, true], ['Upma', 'Breakfast', 'Kitchen', 100, true, 6, [], false],
      ['Veg Grilled Sandwich', 'Sandwiches & bites', 'Kitchen', 160, true, 8, [], false], ['Chicken Club Sandwich', 'Sandwiches & bites', 'Kitchen', 220, false, 10, [], false], ['Paneer Tikka Panini', 'Sandwiches & bites', 'Kitchen', 230, true, 10, [], true], ['Peri Peri Fries', 'Sandwiches & bites', 'Kitchen', 150, true, 7, ['Extra peri peri']],
      ['Butter Croissant', 'Bakery', 'Bakery', 120, true, 3, [], false], ['Blueberry Muffin', 'Bakery', 'Bakery', 110, true, 3, [], false], ['Chocolate Brownie', 'Bakery', 'Bakery', 130, true, 3, [], false], ['Cheesecake Slice', 'Bakery', 'Bakery', 190, true, 3, [], false, true],
    ],
    login: { domain: 'brewandbite.in', password: 'cafe12345', owner: 'Tara Nair', manager: 'Cal Dsouza', admin: 'Tia Roy' },
    waiters: [{ name: 'Alisha Khan', phone: '9833100001', area: 'Indoor' }, { name: 'Dhruv Menon', phone: '9833100002', area: 'Indoor' }, { name: 'Pallavi More', phone: '9833100003', area: 'Courtyard' }],
    chefs: [{ name: 'Barista Joel', phone: '9833200001', station: 'Coffee bar' }, { name: 'Sheetal Gokhale', phone: '9833200002', station: 'Kitchen' }, { name: 'Baker Anwar', phone: '9833200003', station: 'Bakery' }],
    customers: ['Ira Banerjee', 'Kabir Sharma', 'Naina Pillai', 'Rudra Kulkarni', 'Zoya Merchant', 'Aarav Joshi', 'Diya Reddy', 'Veer Anand'],
    dailyVolume: 8,
  },
];

const SERVICE_STAFF_PIN = { waiter: '1111', chef: '2222' };
const log: string[] = [];

async function build(cfg: Config, index: number) {
  const rnd = rng(1000 + index * 77);
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
  const [r] = await db.insert(s.restaurants).values({
    name: cfg.name, city: cfg.city, address: cfg.address, slug: cfg.slug, plan: cfg.plan, theme: cfg.theme, branding: cfg.branding, features: PLANS[cfg.plan], landing: cfg.landing,
  }).returning();
  const rid = r.id;
  if (cfg.extraDomain && !REMOTE) await db.insert(s.tenantDomains).values({ domain: cfg.extraDomain, restaurantId: rid });

  const areaRows = await db.insert(s.areas).values(cfg.areas.map((a, i) => ({ restaurantId: rid, name: a.name, sort: i + 1 }))).returning();
  const areaId = Object.fromEntries(areaRows.map((a) => [a.name, a.id]));
  const stationRows = await db.insert(s.stations).values(cfg.stations.map((name) => ({ restaurantId: rid, name }))).returning();
  const stationId = Object.fromEntries(stationRows.map((x) => [x.name, x.id]));

  // readable QR codes in the demo (/t/demo-t3), so the cheat sheet can list them
  const tableDefs = cfg.areas.flatMap((a) => range(a.prefix, a.from, a.n).map((code, i) => ({ restaurantId: rid, areaId: areaId[a.name], code, seats: a.seats[i % a.seats.length], shape: a.shape, qrToken: `${cfg.slug}-${code.toLowerCase()}` })));
  const tableRows = await db.insert(s.tables).values(tableDefs).returning();
  const tableByCode = Object.fromEntries(tableRows.map((t) => [t.code, t]));

  // staff: owner, manager and admin sign in with email + password; waiters and chefs with phone + PIN
  const L = cfg.login;
  const mk = async (v: Omit<typeof s.staff.$inferInsert, 'restaurantId'>) => (await db.insert(s.staff).values({ restaurantId: rid, ...v }).returning())[0];
  const ph = (n: number) => `${97 + index}0000000${n}`.slice(0, 10);
  await mk({ name: L.owner, phone: ph(1), email: `owner@${L.domain}`, role: 'owner', passwordHash: hash(L.password) });
  await mk({ name: L.manager, phone: ph(2), email: `manager@${L.domain}`, role: 'manager', passwordHash: hash(L.password) });
  await mk({ name: L.admin, phone: ph(3), email: `admin@${L.domain}`, role: 'admin', passwordHash: hash(L.password) });
  const waiterRows: (typeof s.staff.$inferSelect)[] = [];
  for (const w of cfg.waiters) waiterRows.push(await mk({ name: w.name, phone: w.phone, role: 'waiter', pinHash: hash(SERVICE_STAFF_PIN.waiter), areaId: areaId[w.area] }));
  const chefRows: (typeof s.staff.$inferSelect)[] = [];
  for (const c of cfg.chefs) chefRows.push(await mk({ name: c.name, phone: c.phone, role: 'chef', pinHash: hash(SERVICE_STAFF_PIN.chef), stationId: stationId[c.station], maxParallel: 4 }));
  const chefOf = (stId: number) => chefRows.find((c) => c.stationId === stId)!;

  // each waiter owns the tables of their area (an area with two waiters is split between them)
  const waiterOfTable = new Map<number, (typeof waiterRows)[number]>();
  for (const a of cfg.areas) {
    const ws = waiterRows.filter((w) => w.areaId === areaId[a.name]);
    const ts = tableRows.filter((t) => t.areaId === areaId[a.name]);
    ts.forEach((t, i) => waiterOfTable.set(t.id, ws[i % Math.max(ws.length, 1)] ?? waiterRows[0]));
  }
  await db.insert(s.waiterTables).values([...waiterOfTable].map(([tableId, w]) => ({ staffId: w.id, tableId })));

  // menu
  const catRows = await db.insert(s.categories).values(cfg.categories.map((name, i) => ({ restaurantId: rid, name, sort: i }))).returning();
  const cat = Object.fromEntries(catRows.map((c) => [c.name, c.id]));
  const dishRows = await db.insert(s.dishes).values(cfg.dishes.map(([name, c, st, rs, veg, prep, options = [], spice = true, soldOut = false]) => ({
    restaurantId: rid, name, categoryId: cat[c], stationId: stationId[st], price: rs * 100, veg, prepMinutes: prep, options, hasSpice: spice, available: !soldOut,
  }))).returning();
  const dishByName = Object.fromEntries(dishRows.map((d) => [d.name, d]));
  const dishesOnSale = dishRows.filter((d) => d.available);

  await db.update(s.restaurants).set({ landing: { ...cfg.landing, highlightDishIds: cfg.highlights.map((n) => dishByName[n].id) } }).where(eq(s.restaurants.id, rid));

  // guests who have visited before
  const custRows = await db.insert(s.customers).values(cfg.customers.map((name, i) => ({ restaurantId: rid, name, phone: `99${index}00${String(i).padStart(5, '0')}`.slice(0, 10), visits: 0 }))).returning();
  const visits = new Map<number, number>();

  // ---------- 14 days of closed sessions, orders and paid bills ----------
  type Plan = { tableId: number; guests: number; opened: Date; closed: Date; waiterId: number; customerId: number | null; byCustomer: boolean; lines: { dish: (typeof dishRows)[number]; qty: number; guestNo: number }[]; method: string };
  const plans: Plan[] = [];
  for (let d = 0; d <= 14; d++) {
    const dow = new Date(Date.now() - d * 86400000).getDay();
    const n = d === 0 ? 5 : cfg.dailyVolume + (dow === 5 || dow === 6 || dow === 0 ? 5 : 0) + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const t = pick(tableRows);
      const guests = 1 + Math.floor(rnd() * Math.min(t.seats, 5));
      const opened = d === 0 ? minsAgo(160 + Math.floor(rnd() * 380)) : dayAt(d, rnd() < 0.45 ? 12 + rnd() * 2.5 : 19 + rnd() * 3);
      const lines = Array.from({ length: 2 + Math.floor(rnd() * 4) }, () => ({ dish: pick(dishRows), qty: 1 + Math.floor(rnd() * 2), guestNo: Math.floor(rnd() * (guests + 1)) }));
      const cust = rnd() < 0.4 ? pick(custRows) : null;
      if (cust) visits.set(cust.id, (visits.get(cust.id) ?? 0) + 1);
      plans.push({ tableId: t.id, guests, opened, closed: addMins(opened, 40 + Math.floor(rnd() * 50)), waiterId: waiterOfTable.get(t.id)!.id, customerId: cust?.id ?? null, byCustomer: !!cust && rnd() < 0.6, lines, method: pick(['upi', 'upi', 'card', 'cash']) });
    }
  }
  const sessIds: number[] = [];
  for (const part of chunks(plans)) sessIds.push(...(await db.insert(s.sessions).values(part.map((p) => ({ restaurantId: rid, tableId: p.tableId, guestCount: p.guests, waiterId: p.waiterId, customerId: p.customerId, status: 'closed' as const, openedAt: p.opened, closedAt: p.closed }))).returning({ id: s.sessions.id })).map((x) => x.id));
  const orderIds: number[] = [];
  for (const [ci, part] of chunks(plans).entries()) orderIds.push(...(await db.insert(s.orders).values(part.map((p, i) => ({ restaurantId: rid, sessionId: sessIds[ci * 400 + i], placedBy: p.byCustomer ? 'customer' as const : 'staff' as const, staffId: p.byCustomer ? null : p.waiterId, createdAt: addMins(p.opened, 3) }))).returning({ id: s.orders.id })).map((x) => x.id));
  const itemRows: (typeof s.orderItems.$inferInsert)[] = [];
  const billRows: (typeof s.bills.$inferInsert)[] = [];
  plans.forEach((p, i) => {
    let sub = 0;
    for (const l of p.lines) {
      sub += l.qty * l.dish.price;
      const created = addMins(p.opened, 3), ready = addMins(created, l.dish.prepMinutes + Math.floor(rnd() * 4));
      itemRows.push({
        restaurantId: rid, orderId: orderIds[i], sessionId: sessIds[i], dishId: l.dish.id, stationId: l.dish.stationId, qty: l.qty, guestNo: l.guestNo, spice: l.dish.hasSpice ? pick([...SPICE]) : null,
        unitPrice: l.dish.price, status: 'served', claimedBy: chefOf(l.dish.stationId).id, claimedAt: addMins(created, 1), readyAt: ready, servedAt: addMins(ready, 2), createdAt: created,
      });
    }
    const tax = Math.round((sub * r.taxPercent) / 100);
    billRows.push({ restaurantId: rid, sessionId: sessIds[i], subtotal: sub, tax, total: sub + tax, method: p.method, paidAt: p.closed, staffId: p.waiterId });
  });
  for (const part of chunks(itemRows)) await db.insert(s.orderItems).values(part);
  for (const part of chunks(billRows)) await db.insert(s.bills).values(part);
  for (const [id, n] of visits) await db.update(s.customers).set({ visits: n }).where(eq(s.customers.id, id));

  // ---------- this evening: four open tables in different states ----------
  // A: one dish ready (a pick-up alert is open) and one served; B: cooking, cooking, waiting; C: both waiting; D: everything served and the bill is requested
  const firstOfEachWaiter = waiterRows.map((w) => tableRows.find((t) => waiterOfTable.get(t.id)!.id === w.id)).filter((t): t is (typeof tableRows)[number] => !!t);
  const liveTables = [...firstOfEachWaiter, tableRows.find((t) => !firstOfEachWaiter.includes(t))!].slice(0, 4);
  let k = 0;
  const nextDish = () => dishesOnSale[(k++ * 5 + index) % dishesOnSale.length];
  type St = 'waiting' | 'cooking' | 'ready' | 'served';
  const scenario: { guests: number; age: number; lines: [St, number][]; customer?: number }[] = [
    { guests: 2, age: 38, lines: [['ready', 1], ['served', 1], ['served', 2]] },
    { guests: 4, age: 24, lines: [['cooking', 2], ['cooking', 1], ['waiting', 1]], customer: 0 },
    { guests: 3, age: 9, lines: [['waiting', 1], ['waiting', 2]] },
    { guests: 3, age: 55, lines: [['served', 1], ['served', 2], ['served', 1]] },
  ];
  const liveSessions: { id: number; table: (typeof tableRows)[number]; waiter: (typeof waiterRows)[number] }[] = [];
  for (const [si, sc] of scenario.entries()) {
    const t = liveTables[si];
    if (!t) continue;
    const w = waiterOfTable.get(t.id)!;
    const cust = sc.customer != null ? custRows[sc.customer] : null;
    const [ses] = await db.insert(s.sessions).values({ restaurantId: rid, tableId: t.id, guestCount: sc.guests, waiterId: w.id, customerId: cust?.id ?? null, status: si === 3 ? 'billing' : 'open', openedAt: minsAgo(sc.age) }).returning();
    const [ord] = await db.insert(s.orders).values({ restaurantId: rid, sessionId: ses.id, placedBy: cust ? 'customer' : 'staff', staffId: cust ? null : w.id, createdAt: minsAgo(sc.age - 2) }).returning();
    for (const [status, qty] of sc.lines) {
      const d = nextDish();
      await db.insert(s.orderItems).values({
        restaurantId: rid, orderId: ord.id, sessionId: ses.id, dishId: d.id, stationId: d.stationId, qty, guestNo: 1 + (k % sc.guests), unitPrice: d.price, status,
        claimedBy: status === 'waiting' ? null : chefOf(d.stationId).id, claimedAt: status === 'waiting' ? null : minsAgo(Math.max(sc.age - 5, 2)),
        readyAt: status === 'ready' || status === 'served' ? minsAgo(status === 'ready' ? 2 : 10) : null, servedAt: status === 'served' ? minsAgo(6) : null, createdAt: minsAgo(Math.max(sc.age - 3, 2)),
      });
    }
    liveSessions.push({ id: ses.id, table: t, waiter: w });
  }
  const [A, , , D] = liveSessions;
  const taskRows: (typeof s.tasks.$inferInsert)[] = [];
  if (A) taskRows.push({ restaurantId: rid, tableId: A.table.id, sessionId: A.id, areaId: A.table.areaId, kind: 'food_ready', detail: 'Order is ready to be served', assignedTo: A.waiter.id, createdAt: minsAgo(2) });
  if (D) taskRows.push({ restaurantId: rid, tableId: D.table.id, sessionId: D.id, areaId: D.table.areaId, kind: 'bill', detail: 'Guests asked for the bill', assignedTo: D.waiter.id, createdAt: minsAgo(3) });
  if (taskRows.length) await db.insert(s.tasks).values(taskRows);
  await db.insert(s.activity).values([
    ...(D ? [{ restaurantId: rid, kind: 'bill', text: `${D.table.code} asked for the bill` }] : []),
    ...(A ? [{ restaurantId: rid, kind: 'ready', text: `${chefRows[0].name} marked an order ready for ${A.table.code}` }] : []),
    { restaurantId: rid, kind: 'order', text: `${liveTables[1]?.code ?? 'A table'} placed an order` },
  ]);

  const owner = `owner@${L.domain}`;
  log.push(`${cfg.name} (${cfg.slug}, ${cfg.theme} theme, ${cfg.plan} plan): ${tableRows.length} tables, ${dishRows.length} dishes (${dishRows.length - dishesOnSale.length} out of stock), ${plans.length} past sessions · owner ${owner} / ${L.password}`);
  return { rid, tables: tableRows };
}

for (const [i, cfg] of CONFIGS.entries()) await build(cfg, i);

// ---------- platform: admin from the environment and five requests, one in every stage ----------
const adminEmail = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase(), adminPass = process.env.PLATFORM_ADMIN_PASSWORD;
if (adminEmail && adminPass) {
  const [admin] = await db.insert(s.platformAdmins).values({ name: 'Platform admin', email: adminEmail, passwordHash: bcrypt.hashSync(adminPass, 10) }).returning();
  const at = (days: number, hour = 17) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d; };
  const reqs: { r: typeof s.tenantRequests.$inferInsert; notes: string[] }[] = [
    { r: { restaurantName: 'Green Leaf Cafe', ownerName: 'Neha Kulkarni', phone: '9890000001', email: 'neha@greenleaf.example', city: 'Pune', wantedSlug: 'greenleaf', message: 'Two floors, about 20 tables. Want QR ordering.', status: 'applied', createdAt: minsAgo(90) }, notes: ['Came in through the Apply page. Looks like a good fit for the full plan.'] },
    { r: { restaurantName: 'Biryani House', ownerName: 'Imran Shaikh', phone: '9890000002', email: 'imran@biryanihouse.example', city: 'Mumbai', wantedSlug: 'biryanihouse', message: 'We do dine-in and takeaway.', status: 'contacted', followUpAt: at(0), createdAt: minsAgo(60 * 30) }, notes: ['Called on the phone. Wants to see the kitchen screen working.', 'Promised a demo walkthrough: follow up today.'] },
    { r: { restaurantName: 'Cloud Tiffin', ownerName: 'Ravi Menon', phone: '9890000003', email: 'ravi@cloudtiffin.example', city: 'Bengaluru', wantedSlug: 'cloudtiffin', message: 'Delivery only, no dining room.', status: 'planning', plan: 'basic', followUpAt: at(2), createdAt: minsAgo(60 * 80) }, notes: ['No tables, so only the kitchen queue and billing matter. Basic plan.'] },
    { r: { restaurantName: 'Masala Magic', ownerName: 'Sunita Rao', phone: '9890000004', email: 'sunita@masalamagic.example', city: 'Hyderabad', wantedSlug: 'masalamagic', message: 'Family restaurant, 14 tables, 3 waiters.', status: 'building', plan: 'full', followUpAt: at(1), createdAt: minsAgo(60 * 150) }, notes: ['Menu received on WhatsApp (32 dishes). Entering it now.', 'Wants warm colours and the classic theme.'] },
    { r: { restaurantName: 'Chai Point Express', ownerName: 'Arun Gupta', phone: '9890000005', email: 'arun@chaipoint.example', city: 'Delhi', wantedSlug: 'chaiexpress', message: 'Street kiosk, standing only.', status: 'rejected', createdAt: minsAgo(60 * 200) }, notes: ['A standing kiosk with no tables is not what DineOS is built for. Told them politely.'] },
  ];
  for (const { r: req, notes } of reqs) {
    const [row] = await db.insert(s.tenantRequests).values(req).returning();
    await db.insert(s.requestNotes).values(notes.map((text, i) => ({ requestId: row.id, adminId: admin.id, text, createdAt: minsAgo(60 * (24 - i * 5)) })));
  }
  log.push(`Platform admin ${adminEmail}${REMOTE ? "" : ` / ${adminPass}`} · 5 sample requests`);
} else {
  log.push('Platform admin NOT created: set PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD in .env');
}
// the panel's public read-only demo account, when PLATFORM_DEMO_EMAIL / PLATFORM_DEMO_PASSWORD are set (pnpm platform:demo-viewer does the same later)
if (process.env.PLATFORM_DEMO_EMAIL) {
  try { log.push(await upsertDemoViewer()); } catch (e) { log.push('Demo viewer NOT created: ' + (e as Error).message); }
}

console.log('Demo data ready:\n  ' + log.join('\n  '));
await sql.end();
