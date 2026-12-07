import { useDemoMode, useTenant } from '@dineos/core';

/**
 * "Fill with demo data": a small link under a form that fills it with realistic sample values. The person still presses the form's own
 * Send / Save / Sign in. One switch decides whether it shows: the server's DEMO_SLUGS (see apps/api/src/lib/demo.ts).
 *   - on a restaurant address: only when that restaurant is a demo restaurant (`tenant.demo`); real restaurants never show it
 *   - on the product site: only while demo mode is on
 * Off (the default), the links are not rendered at all, in development and production alike.
 */
export function DemoFill({ onFill, label = 'Fill with demo data', where = 'restaurant' }: { onFill: () => void; label?: string; where?: 'restaurant' | 'product' }) {
  if (!useDemoMode(where)) return null;
  return <DemoButton onFill={onFill} label={label} />;
}
/** The link itself, for callers that have already checked demo mode (several choices in a row, for example) */
export function DemoButton({ onFill, label }: { onFill: () => void; label: string }) {
  return <button type="button" data-demo-fill="" onClick={onFill} className="self-start border-0 bg-transparent p-0 text-accent text-[13px] font-semibold">{label}</button>;
}

/** The public demo sign-ins made by `pnpm demo:reset` and `pnpm demo:seed-prod` (docs/LOCAL-DEMO.md), by restaurant address */
const LOGINS: Record<string, { domain: string; password: string; waiter: string; chef: string }> = {
  demo: { domain: 'spiceroute.in', password: 'demo12345', waiter: '9811100001', chef: '9812200001' },
  xyz: { domain: 'urbantadka.in', password: 'xyz12345', waiter: '9821100001', chef: '9822200001' },
  testcafe: { domain: 'brewandbite.in', password: 'cafe12345', waiter: '9833100001', chef: '9833200001' },
};
export type DemoLogin = (kind: 'email' | 'pin', role: string) => [string, string];
/** This restaurant's demo sign-ins, or null when it is not a demo restaurant (or has no known demo logins) */
export function useDemoLogin(): DemoLogin | null {
  const t = useTenant().data;
  const l = t?.demo ? LOGINS[t.slug] : undefined;
  if (!l) return null;
  return (kind, role) => (kind === 'pin' ? (role.toLowerCase() === 'chef' ? [l.chef, '2222'] : [l.waiter, '1111']) : [`${role.toLowerCase()}@${l.domain}`, l.password]);
}
/** Is the restaurant behind this address a demo restaurant (server's DEMO_SLUGS)? */
export const useIsDemoRestaurant = () => useDemoMode('restaurant');

// ---------- sample values ----------
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const n = (digits: number) => Array.from({ length: digits }, () => Math.floor(Math.random() * 10)).join('');
export const demoPhone = () => pick(['98', '97', '99', '96']) + n(8);
export const demoPerson = () => pick(['Aarav Shah', 'Meera Nair', 'Rohan Kulkarni', 'Isha Menon', 'Kabir Singh', 'Anaya Rao']);
export const demoGuests = () => pick([2, 2, 3, 4]);

/** A sample application: the address is always new (demo-cafe-4821), so it never clashes with a real one */
export function demoApplication() {
  const [name, kind, city] = pick([['Riverside Cafe', 'cafe', 'Pune'], ['Masala Lane Kitchen', 'kitchen', 'Mumbai'], ['Curry Leaf Bistro', 'bistro', 'Bengaluru'], ['Tandoor Tales Grill', 'grill', 'Delhi'], ['Chai & Chaat House', 'house', 'Jaipur']] as const);
  const owner = demoPerson();
  return {
    restaurantName: name, ownerName: owner, phone: demoPhone(), email: owner.split(' ')[0].toLowerCase() + n(2) + '@example.test', city,
    wantedSlug: `demo-${kind}-${n(4)}`, message: 'About 12 tables, two waiters and a small kitchen. We would like QR ordering and a kitchen screen.',
  };
}

const DISHES: [string, string, number, boolean, string][] = [
  ['Paneer Lababdar', 'Cottage cheese in a rich onion and tomato gravy', 310, true, 'Jain, Extra gravy'], ['Mutton Seekh Roll', 'Minced mutton kebab rolled in a flaky paratha', 280, false, 'Extra onion'],
  ['Dahi Kebab', 'Soft hung curd kebabs, shallow fried', 240, true, ''], ['Kolhapuri Chicken', 'Spicy chicken curry in a roasted coconut masala', 360, false, 'Boneless'],
];
export function demoDish() {
  const [name, description, price, veg, options] = pick(DISHES);
  return { name, description, price, veg, prepMinutes: 10 + Math.floor(Math.random() * 12), options };
}
export function demoStaff(role: string) {
  const name = demoPerson();
  return { name, phone: demoPhone(), pin: n(4), email: name.split(' ')[0].toLowerCase() + n(2) + '@example.test', password: 'demo12345' + (role === 'manager' ? '!' : '') };
}
export const demoTableCode = () => 'D' + (10 + Math.floor(Math.random() * 80));
export const demoArea = () => pick(['Garden', 'Mezzanine', 'Balcony', 'Family room']);
export const demoNote = () => pick(['Less spicy, please', 'No onion and garlic', 'Extra chutney on the side', 'Serve the starters first']);
export const demoRestaurant = () => ({ name: 'Spice Route', address: 'FC Road, Shivajinagar', city: 'Pune', taxPercent: 5 });
export const demoLanding = () => ({
  heroTitle: 'Good food, slowly', heroSubtitle: 'Cooked fresh to order, served to your table',
  about: 'A neighbourhood restaurant with a small kitchen and a short menu that changes with the season. Scan the QR on your table to order.',
  hours: 'Mon to Fri  12:00 to 23:00\nSat and Sun  11:00 to 23:30', address: 'FC Road, Pune', phone: '+91 98765 43210', mapLink: 'https://maps.google.com/?q=FC+Road+Pune',
});
