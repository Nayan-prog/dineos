import { useQuery } from '@tanstack/react-query';
import type { BrandingTokens, LandingContent, PlatformDemoMode } from '@dineos/shared';
import { api, session } from './api';

/**
 * Demo mode in the panel. One switch: the server's DEMO_SLUGS (GET /api/platform/demo-mode). Off (the default) = no fill links and no demo
 * account on the sign-in page. The sign-in page only ever fills the read-only demo viewer, never a real admin.
 */
export function usePlatformDemoMode() {
  return useQuery({ queryKey: ['demo-mode'], queryFn: () => api<PlatformDemoMode>('/demo-mode', { anon: true }), staleTime: 5 * 60_000, retry: false });
}

/** "Fill with demo data": fills the form; the person still presses its button. Only while demo mode is on. */
export function DemoFill({ onFill, label = 'Fill with demo data' }: { onFill: () => void; label?: string }) {
  if (usePlatformDemoMode().data?.on !== true) return null;
  return <button type="button" data-demo-fill="" onClick={onFill} className="self-start border-0 bg-transparent p-0 text-blue text-[13px] font-semibold">{label}</button>;
}

// ---------- the read-only demo viewer ----------
export const READ_ONLY = 'Demo account is read-only';
/** Signed in as the demo viewer? Every change is refused by the API anyway; this only greys the buttons out. */
export const isViewer = () => session.get()?.admin.role === 'viewer';
/** Spread LAST on any control that changes something: disabled with a tooltip for the viewer, untouched for everyone else */
export const writeProps = (): { disabled?: true; title?: string } => (isViewer() ? { disabled: true, title: READ_ONLY } : {});

// ---------- sample values ----------
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const digits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
export const demoNote = () => pick(['Called the owner. Wants a walkthrough of the kitchen screen.', 'Sent the demo link. Will reply by Friday.', 'Menu received on WhatsApp, about 30 dishes.']);
export function demoUser() {
  const name = pick(['Aarav Shah', 'Meera Nair', 'Rohan Kulkarni', 'Isha Menon']);
  return { name, email: name.split(' ')[0].toLowerCase() + digits(2) + '@example.test', phone: pick(['98', '97', '99']) + digits(8) };
}
/** A new restaurant address that never clashes: demo-<first word>-4821 */
export const demoSlug = (base: string) => `demo-${(base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').split('-')[0] || 'cafe').slice(0, 12)}-${digits(4)}`;
export const demoLanding = (): LandingContent => ({
  heroTitle: 'Good food, slowly', heroSubtitle: 'Cooked fresh to order, served to your table',
  about: 'A neighbourhood restaurant with a small kitchen and a short menu that changes with the season. Scan the QR on your table to order.',
  hours: 'Mon to Fri  12:00 to 23:00\nSat and Sun  11:00 to 23:30', address: 'FC Road, Pune', phone: '+91 98765 43210', mapLink: 'https://maps.google.com/?q=FC+Road+Pune',
});
export const demoBranding = (): BrandingTokens => pick<BrandingTokens>([
  { primary: '#e07a3f', accent: '#f5b454', font: 'Playfair Display', radius: 'lg' },
  { primary: '#3b82f6', accent: '#7db0f9', font: 'Inter', radius: 'md' },
  { primary: '#5eb88a', accent: '#c9b29b', font: 'Nunito', radius: 'sm' },
]);
