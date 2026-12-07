import { useMutation, useQuery } from '@tanstack/react-query';
import type { DemoMode, DemoRestaurant, Tenant } from '@dineos/shared';
import { useCore } from './provider';
import { qk } from './keys';

export type { DemoMode, DemoRestaurant };

export type SlugCheck = { available: boolean; reason: string | null; url?: string };

/** The product site's calls (no sign-in): check an address, apply, find a restaurant by its code */
export function usePublicSite() {
  const { api } = useCore();
  return {
    checkSlug: (slug: string) => api<SlugCheck>(`/public/slug-available?slug=${encodeURIComponent(slug)}`, { token: null }),
    apply: useMutation({ mutationFn: (body: Record<string, unknown>) => api<{ ok: true }>('/public/tenant-requests', { body, token: null }) }),
    find: useMutation({ mutationFn: (code: string) => api<{ url: string }>(`/public/find?slug=${encodeURIComponent(code.trim().toLowerCase())}`, { token: null }) }),
  };
}

/** The product site's demo mode: on/off, the demo restaurants for "Try the live demo" and the panel's demo viewer (server env DEMO_SLUGS) */
export function usePublicDemoMode(opts: { enabled?: boolean } = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.publicDemoMode(), queryFn: () => api<DemoMode>('/public/demo-mode', { token: null }), staleTime: 5 * 60_000, retry: false, enabled: opts.enabled ?? true });
}

/**
 * Is demo mode on here? The one switch is the server's DEMO_SLUGS: on a restaurant address it is that restaurant's `demo` flag (only the
 * listed restaurants), on the product site it is the server's demo mode. False while loading, on error and whenever it is off, so the
 * "Fill with demo data" buttons never show by default.
 */
export function useDemoMode(where: 'restaurant' | 'product' = 'restaurant'): boolean {
  const { api } = useCore();
  const t = useQuery({ queryKey: qk.tenant(), queryFn: () => api<Tenant>('/tenant'), staleTime: 60_000, enabled: where === 'restaurant' });
  const p = usePublicDemoMode({ enabled: where === 'product' });
  return where === 'restaurant' ? t.data?.demo === true : p.data?.on === true;
}
