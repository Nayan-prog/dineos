import { useTenant } from '@dineos/core';

/**
 * Two kinds of demo helpers:
 * - Sign-in helpers ("Fill as demo owner / waiter / chef", the guest's demo code): shown on a restaurant the server marks as a demo
 *   (`tenant.demo`, from DEMO_SLUGS), in development and in production alike. Real restaurants never see them.
 * - "Fill with demo data" on every other form (Apply, Add dish, Add staff, ...): development only; in a production build
 *   `import.meta.env.DEV` is false and these links are not in the page at all.
 */
export const DEMO_MODE = import.meta.env.DEV;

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
/** Is the restaurant behind this address a public demo (server's DEMO_SLUGS)? */
export const useIsDemoRestaurant = () => !!useTenant().data?.demo;

const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const n = (digits: number) => Array.from({ length: digits }, () => Math.floor(Math.random() * 10)).join('');
export const demoPhone = () => pick(['98', '97', '99', '96']) + n(8);
export const demoPerson = () => pick(['Aarav Shah', 'Meera Nair', 'Rohan Kulkarni', 'Isha Menon', 'Kabir Singh', 'Anaya Rao']);

/** The small blue fill link. Shown as is: callers decide when (sign-in helpers: demo restaurants only). */
export function DemoButton({ onFill, label }: { onFill: () => void; label: string }) {
  return <button type="button" onClick={onFill} className="self-start border-0 bg-transparent p-0 text-accent text-[13px] font-semibold">{label}</button>;
}
/** "Fill with demo data" on an entry form: development builds only */
export function DemoFill({ onFill, label = 'Fill with demo data' }: { onFill: () => void; label?: string }) {
  if (!DEMO_MODE) return null;
  return <DemoButton onFill={onFill} label={label} />;
}

// ---------- sample entries for the manager forms ----------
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
