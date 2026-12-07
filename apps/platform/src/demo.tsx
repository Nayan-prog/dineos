/**
 * "Fill with demo data" links for trying the panel out. Local development only: never in a production build (import.meta.env.PROD),
 * whatever DEMO_SLUGS says. The demo admin's password below is then an empty string, so it is not in the bundle either.
 */
export const DEMO_MODE = !import.meta.env.PROD;

const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const digits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
/** The platform admin made by `pnpm demo:reset` (docs/LOCAL-DEMO.md) */
export const DEMO_ADMIN = DEMO_MODE ? { email: 'admin@dineos.local', password: 'admin12345' } : { email: '', password: '' };
export const demoNote = () => pick(['Called the owner. Wants a walkthrough of the kitchen screen.', 'Sent the demo link. Will reply by Friday.', 'Menu received on WhatsApp, about 30 dishes.']);
export function demoUser() {
  const name = pick(['Aarav Shah', 'Meera Nair', 'Rohan Kulkarni', 'Isha Menon']);
  return { name, email: name.split(' ')[0].toLowerCase() + digits(2) + '@example.test', phone: pick(['98', '97', '99']) + digits(8) };
}

export function DemoFill({ onFill, label = 'Fill with demo data' }: { onFill: () => void; label?: string }) {
  if (!DEMO_MODE) return null;
  return <button type="button" onClick={onFill} className="self-start border-0 bg-transparent p-0 text-accent text-[13px] font-semibold">{label}</button>;
}
