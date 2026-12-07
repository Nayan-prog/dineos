import { z } from 'zod';

// ---------- themes ----------
/** A theme is a set of screens (ui/themes/<name>/). "base" is the default; a restaurant can also have its own screens (ui/tenants/<slug>/). */
export const THEMES = ['base', 'modern', 'classic'] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = (s: string): s is Theme => (THEMES as readonly string[]).includes(s);

// ---------- design tokens ----------
/** Google fonts a restaurant may choose (the font is loaded only on that restaurant's address) */
export const FONTS = ['Comfortaa', 'Inter', 'Poppins', 'Playfair Display', 'Lora', 'Montserrat', 'Roboto Slab', 'DM Sans', 'Merriweather', 'Nunito'] as const;
export type FontName = (typeof FONTS)[number];
export const RADII = ['none', 'sm', 'md', 'lg'] as const;
export type Radius = (typeof RADII)[number];
/** md = what the app looks like today */
export const RADIUS_SCALE: Record<Radius, number> = { none: 0, sm: 0.5, md: 1, lg: 1.6 };
export const DENSITIES = ['compact', 'comfortable'] as const;
export type Density = (typeof DENSITIES)[number];
/** comfortable = what the app looks like today */
export const DENSITY_SCALE: Record<Density, number> = { compact: 0.88, comfortable: 1 };

/** What a restaurant can change about how its screens look. Every field is optional: an unset field keeps the DineOS default. */
export type BrandingTokens = {
  logoUrl?: string;
  /** main brand colour: buttons, active tabs */
  primary?: string;
  /** highlight colour: links, small accents */
  accent?: string;
  background?: string;
  /** cards, panels, inputs */
  surface?: string;
  /** main text */
  text?: string;
  font?: FontName;
  radius?: Radius;
  density?: Density;
};
export type Branding = BrandingTokens;

/** Defaults = the current DineOS look. Screens without branding use exactly these. */
export const DEFAULT_TOKENS = { primary: '#3b82f6', accent: '#7db0f9', background: '#0b0b0c', surface: '#111113', text: '#f2f2f3', font: 'Comfortaa', radius: 'md', density: 'comfortable' } as const;

const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #3b82f6');
const url = z.string().trim().max(500).refine((v) => v === '' || /^(https?:\/\/|\/uploads\/)/.test(v), 'Use a web address (https://...) or an uploaded file');

export const brandingInput = z.object({
  logoUrl: url.optional(), primary: hex.optional(), accent: hex.optional(), background: hex.optional(), surface: hex.optional(), text: hex.optional(),
  font: z.enum(FONTS).optional(), radius: z.enum(RADII).optional(), density: z.enum(DENSITIES).optional(),
}).strict();

// ---------- landing page content ----------
export type LandingContent = {
  heroTitle?: string;
  heroSubtitle?: string;
  heroImage?: string;
  about?: string;
  /** dish ids shown as "from our menu" */
  highlightDishIds?: number[];
  /** one line per row, e.g. "Mon to Fri  12:00 to 23:00" */
  hours?: string;
  address?: string;
  phone?: string;
  mapLink?: string;
  gallery?: string[];
  social?: { instagram?: string; facebook?: string; x?: string; website?: string };
};

const text = (max: number) => z.string().trim().max(max);
export const landingInput = z.object({
  heroTitle: text(120).optional(), heroSubtitle: text(240).optional(), heroImage: url.optional(), about: text(2000).optional(),
  highlightDishIds: z.array(z.number().int().positive()).max(12).optional(), hours: text(500).optional(), address: text(240).optional(),
  phone: text(40).optional(), mapLink: url.optional(), gallery: z.array(url).max(12).optional(),
  social: z.object({ instagram: url.optional(), facebook: url.optional(), x: url.optional(), website: url.optional() }).strict().optional(),
}).strict();

// ---------- colour maths (used by the web app and the platform preview) ----------
const toRgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const lin = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const luminance = (h: string) => { const [r, g, b] = toRgb(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
/** WCAG contrast ratio between two #rrggbb colours (1 to 21) */
export function contrastRatio(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** The text colour for a button / badge on `bg`: white if it passes WCAG AA (4.5:1), otherwise black if that passes better */
export function readableOn(bg: string): '#ffffff' | '#000000' {
  return contrastRatio('#ffffff', bg) >= 4.5 || contrastRatio('#ffffff', bg) >= contrastRatio('#000000', bg) ? '#ffffff' : '#000000';
}
/** Mix two colours: weight 0 = a, 1 = b */
export function mix(a: string, b: string, weight: number) {
  const [p, q] = [toRgb(a), toRgb(b)];
  return toHex(p.map((v, i) => v + (q[i] - v) * weight));
}
