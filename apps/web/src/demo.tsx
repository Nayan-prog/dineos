/**
 * "Fill with demo data": a small link under a form that fills it with sample values, for trying the product out.
 * Development only: in a production build `import.meta.env.DEV` is false and these links are not in the page at all.
 */
export const DEMO_MODE = import.meta.env.DEV;

/** The restaurant slug from the address (demo-dineos.localhost -> demo; plain localhost -> demo) */
export const demoSlug = () => (location.hostname.split('-dineos')[0].split('.')[0] || 'demo').replace(/^localhost$/, 'demo');

/** Sign-ins created by `pnpm demo:reset` (docs/LOCAL-DEMO.md) */
const LOGINS: Record<string, { domain: string; password: string; waiter: string; chef: string }> = !DEMO_MODE ? {} : {
  demo: { domain: 'spiceroute.in', password: 'demo12345', waiter: '9811100001', chef: '9812200001' },
  xyz: { domain: 'urbantadka.in', password: 'xyz12345', waiter: '9821100001', chef: '9822200001' },
  testcafe: { domain: 'brewandbite.in', password: 'cafe12345', waiter: '9833100001', chef: '9833200001' },
};
export function demoLogin(kind: 'email' | 'pin', role: string): [string, string] {
  const l = LOGINS[demoSlug()] ?? LOGINS.demo;
  if (!l) return ['', ''];
  if (kind === 'pin') return role.toLowerCase() === 'chef' ? [l.chef, '2222'] : [l.waiter, '1111'];
  return [`${role.toLowerCase()}@${l.domain}`, l.password];
}

const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const n = (digits: number) => Array.from({ length: digits }, () => Math.floor(Math.random() * 10)).join('');
export const demoPhone = () => pick(['98', '97', '99', '96']) + n(8);
export const demoPerson = () => pick(['Aarav Shah', 'Meera Nair', 'Rohan Kulkarni', 'Isha Menon', 'Kabir Singh', 'Anaya Rao']);

export function DemoFill({ onFill, label = 'Fill with demo data' }: { onFill: () => void; label?: string }) {
  if (!DEMO_MODE) return null;
  return <button type="button" onClick={onFill} className="self-start border-0 bg-transparent p-0 text-accent text-[13px] font-semibold">{label}</button>;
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
