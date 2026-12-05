// Small pieces shared by the theme and tenant landing pages (not a screen: the registry only looks one folder deeper).
import type { LandingContent, MenuList, Dish } from '@dineos/shared';
import type { Tenant } from '@dineos/core';

/** "Mon to Fri  12:00 to 23:00" lines -> [days, hours] rows (two or more spaces split the columns) */
export function hoursRows(hours?: string): [string, string][] {
  return (hours ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.split(/\s{2,}/); return [m[0], m.slice(1).join(' ')] as [string, string]; });
}

/** The landing content with the restaurant's own address as the fallback */
export function landingOf(t: Tenant | undefined): LandingContent & { title: string; subtitle: string; address: string } {
  const l = t?.landing ?? {};
  return { ...l, title: l.heroTitle || t?.name || '', subtitle: l.heroSubtitle || (t?.city ? `Welcome to ${t.name}, ${t.city}` : ''), address: l.address || [t?.address, t?.city].filter(Boolean).join(', ') };
}

/** The highlighted dishes (by id) out of the public menu; if none are chosen, the first dishes of the menu */
export function highlightDishes(menu: MenuList | undefined, ids?: number[], max = 4): Dish[] {
  const all = (menu ?? []).flatMap((c) => c.dishes);
  const picked = (ids ?? []).map((id) => all.find((d) => d.id === id)).filter((d): d is Dish => !!d);
  return picked.length ? picked : all.slice(0, max);
}

export const telHref = (phone: string) => 'tel:' + phone.replace(/[^\d+]/g, '');
export const socials = (l: LandingContent): [string, string][] => Object.entries(l.social ?? {}).filter(([, v]) => !!v).map(([k, v]) => [k, v as string]);
const SOCIAL_LABEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', x: 'X', website: 'Website' };
export const socialLabel = (k: string) => SOCIAL_LABEL[k] ?? k;
