import { QueryClient } from '@tanstack/react-query';
import type { Role } from '@dineos/shared';
import { createClient, type Api } from './client';
import { createKv, type Kv, type Storage } from './storage';

export type Me = { id: number; name: string; role: Role; stationId: number | null; areaId: number | null; maxParallel: number; onBreak: boolean; restaurantId: number };
export type StaffSession = { token: string; staff: Me };
export type GuestSaved = { token: string; name: string };

export type CoreOptions = {
  /** where the API lives, e.g. '/api' (web, same origin) or 'https://demo-dineos.scaleagee.com/api' */
  baseUrl: string;
  /** the live socket base, e.g. 'wss://demo-dineos.scaleagee.com' (core adds /ws?token=...) */
  wsUrl: string;
  storage: Storage;
  /** signed out by the server (a 401 on a staff call). Core has already forgotten the session. */
  onAuthLost: () => void;
  /** the restaurant is paused */
  onPaused?: () => void;
};

const STAFF_KEY = 'dineos.staff';
const GUEST_KEY = 'dineos.guest';
const parse = <T,>(s: string | null): T | null => { try { return s ? (JSON.parse(s) as T) : null; } catch { return null; } };

export type Core = ReturnType<typeof createCore>;

/** Builds everything the hooks need: the API client, the saved sign-ins, the query cache. Create it once at start-up. */
export function createCore(opts: CoreOptions) {
  const kv: Kv = createKv(opts.storage);
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: true, retry: 1 } } });

  const session = {
    raw: (): string | null => kv.get(STAFF_KEY),
    get: (): StaffSession | null => parse<StaffSession>(kv.get(STAFF_KEY)),
    set: (v: StaffSession) => kv.set(STAFF_KEY, JSON.stringify(v)),
    clear: () => kv.remove(STAFF_KEY),
    subscribe: kv.subscribe,
  };
  const guestSession = {
    get: (qr: string): GuestSaved | null => parse<GuestSaved>(kv.get(GUEST_KEY + qr)),
    set: (qr: string, v: GuestSaved) => kv.set(GUEST_KEY + qr, JSON.stringify(v)),
    clear: (qr: string) => kv.remove(GUEST_KEY + qr),
  };

  const api: Api = createClient({
    baseUrl: opts.baseUrl,
    getToken: () => session.get()?.token ?? null,
    onAuthLost: () => { session.clear(); opts.onAuthLost(); },
    onPaused: opts.onPaused,
  });

  return { api, session, guestSession, kv, queryClient, wsUrl: opts.wsUrl, baseUrl: opts.baseUrl };
}
