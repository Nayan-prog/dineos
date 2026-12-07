/**
 * Public demo restaurants: DEMO_SLUGS=demo,xyz,testcafe (comma list of restaurant addresses).
 * Only these restaurants report `demo: true` from /api/tenant, so only they show the "Fill as demo owner / waiter / chef"
 * sign-in helpers, and only they are listed on the product site's "Try the live demo". Empty or unset (the default) = no demo restaurants.
 */
export const demoSlugs = (): string[] => [...new Set((process.env.DEMO_SLUGS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
export const isDemoSlug = (slug: string) => demoSlugs().includes(slug.toLowerCase());
