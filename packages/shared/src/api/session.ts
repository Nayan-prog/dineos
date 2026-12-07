// Response types for sign-in, "who am I" and the restaurant behind an address. Routes annotate replies with these; @dineos/core hooks return them.
import type { Features } from '../features';
import type { BrandingTokens, LandingContent, Theme } from '../branding';
import type { Role } from '../index';

/** The signed-in staff member (what the API sends back after sign-in and from /auth/me) */
export type Me = {
  id: number; name: string; role: Role; phone: string; email: string | null;
  stationId: number | null; areaId: number | null; maxParallel: number; onBreak: boolean; restaurantId: number;
};
/** POST /auth/login and /auth/pin */
export type LoginResult = { token: string; staff: Me };
/** GET /auth/me */
export type MeResponse = { staff: Me; restaurant: { id: number; name: string; city: string; slug: string } };
/** POST /auth/logout */
export type SessionOk = { ok: true };
/** GET /api/tenant: the restaurant behind this address */
export type Tenant = {
  name: string; slug: string; plan: string; features: Features;
  branding: BrandingTokens;
  /** which set of screens this restaurant uses: base, modern, classic */
  theme: Theme;
  /** the content of the restaurant's own website */
  landing: LandingContent;
  city: string; address: string;
  /** a public demo restaurant (its address is in the server's DEMO_SLUGS): sign-in screens offer the demo logins */
  demo: boolean;
};
/** GET /api/public/demos: the public demo restaurants, for the product site's "Try the live demo" */
export type DemoRestaurant = { slug: string; name: string; theme: Theme; city: string; url: string };
