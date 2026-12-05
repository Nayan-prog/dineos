/** Features a restaurant can have switched on. The platform panel (Phase 2) edits these per restaurant. */
export const FEATURES = ['qrOrdering', 'kitchenQueue', 'alerts', 'shifts', 'analytics', 'billing', 'delivery', 'onlinePayments'] as const;
export type Feature = (typeof FEATURES)[number];
export type Features = Record<Feature, boolean>;

const only = (on: Feature[]): Features => Object.fromEntries(FEATURES.map((f) => [f, on.includes(f)])) as Features;

/** Everything enabled (what existing restaurants get). */
export const ALL_ON: Features = only([...FEATURES]);

/** Ready-made feature sets for new restaurants. */
export const PLANS: Record<'full' | 'basic' | 'cafe', Features> = {
  full: ALL_ON,
  basic: only(['qrOrdering', 'kitchenQueue', 'alerts', 'billing']),
  cafe: only(['qrOrdering', 'alerts', 'billing']),
};
export type Plan = keyof typeof PLANS;

/** Branding a restaurant can set (filled in by later phases). */
export type Branding = { logo?: string; primary?: string; accent?: string; font?: string; radius?: string };

/** URL part of a restaurant address: lowercase letters, digits and hyphens, 1 to 30 characters, not starting or ending with a hyphen. */
export const SLUG_RE = /^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$/;
export const isSlug = (s: string) => SLUG_RE.test(s);
