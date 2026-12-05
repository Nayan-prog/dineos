import { useMutation } from '@tanstack/react-query';
import { useCore } from './provider';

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
