import { QueryClient } from '@tanstack/react-query';

const KEY = 'dineos.platform';
export type Admin = { id: number; name: string; email: string };

export const session = {
  get(): { token: string; admin: Admin } | null { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } },
  set(v: { token: string; admin: Admin }) { localStorage.setItem(KEY, JSON.stringify(v)); },
  clear() { localStorage.removeItem(KEY); },
};

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

/** Calls /api/platform/<path> with the platform token. A 401 signs you out. */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; anon?: boolean } = {}): Promise<T> {
  const token = opts.anon ? null : session.get()?.token;
  const res = await fetch('/api/platform' + path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && !opts.anon) { session.clear(); if (!location.pathname.startsWith('/login')) location.href = '/login'; }
  if (!res.ok) throw new ApiError(res.status, json.error ?? 'Something went wrong');
  return json as T;
}

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: true, retry: 1 } } });
