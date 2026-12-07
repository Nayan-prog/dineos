import { z } from 'zod';
import { isSlug } from './features';

/** Addresses nobody can ask for. "demo" belongs to the demo restaurant only. */
export const RESERVED_SLUGS = ['platform', 'customers', 'www', 'api', 'admin', 'demo'] as const;

export type SlugProblem = 'invalid' | 'reserved';
/** null when the address part is allowed (it may still be taken: the API checks that). */
export function slugProblem(slug: string): SlugProblem | null {
  if (!isSlug(slug)) return 'invalid';
  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) return 'reserved';
  return null;
}

export const REQUEST_STATUSES = ['applied', 'contacted', 'planning', 'building', 'live', 'rejected'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const TEMPLATES = ['restaurant', 'cafe', 'cloud-kitchen'] as const;
export type TemplateName = (typeof TEMPLATES)[number];

/** The Apply form on the product site */
export const applyInput = z.object({
  restaurantName: z.string().trim().min(2).max(80),
  ownerName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(15).regex(/^[0-9+ -]+$/, 'Enter a phone number'),
  email: z.string().trim().toLowerCase().email().max(120),
  city: z.string().trim().max(80).default(''),
  wantedSlug: z.string().trim().toLowerCase().max(30),
  message: z.string().trim().max(1000).default(''),
  /** sent by "Fill with demo data": kept only while the server's demo mode is on (tagged, deleted after 24 h) */
  demo: z.boolean().optional(),
});
export type ApplyInput = z.infer<typeof applyInput>;
