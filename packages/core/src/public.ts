import { useMutation, useQuery } from '@tanstack/react-query';
import type { DemoRestaurant } from '@dineos/shared';
import { useCore } from './provider';
import { qk } from './keys';

export type { DemoRestaurant };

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

/** The product site's "Try the live demo": the restaurants the server lists in DEMO_SLUGS (an empty list when there are none) */
export function usePublicDemos() {
  const { api } = useCore();
  return useQuery({ queryKey: qk.publicDemos(), queryFn: () => api<DemoRestaurant[]>('/public/demos', { token: null }), staleTime: 5 * 60_000, retry: false });
}
