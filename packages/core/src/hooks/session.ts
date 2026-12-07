import { useMemo, useSyncExternalStore } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCore } from '../provider';
import { qk } from '../keys';
import type { LoginResult, Me, MeResponse, SessionOk } from '@dineos/shared';
import type { StaffSession } from '../core';
import type { QueryOpts } from './util';

/** Who is signed in on this device (from the saved sign-in). Re-renders when someone signs in or out. */
export function useSession() {
  const { session } = useCore();
  const raw = useSyncExternalStore(session.subscribe, session.raw, session.raw);
  return useMemo(() => {
    let s: StaffSession | null = null;
    try { s = raw ? (JSON.parse(raw) as StaffSession) : null; } catch { s = null; }
    return { token: s?.token ?? null, staff: s?.staff ?? null, signedIn: !!s };
  }, [raw]);
}

/** The signed-in person's profile and restaurant, fresh from the server: { staff, restaurant } */
export function useMe(opts: QueryOpts = {}) {
  const { api } = useCore();
  const { signedIn } = useSession();
  const q = useQuery({ queryKey: qk.me(), queryFn: () => api<MeResponse>('/auth/me'), enabled: signedIn && opts.enabled !== false, refetchInterval: opts.refetchInterval });
  return Object.assign(q, { staff: q.data?.staff as Me | undefined, restaurant: q.data?.restaurant as MeResponse['restaurant'] | undefined });
}

/** Owner, manager or admin: email + password. Saves the sign-in on success. */
export function useLogin() {
  const { api, session, queryClient } = useCore();
  return useMutation({
    mutationFn: (v: { email: string; password: string }) => api<LoginResult>('/auth/login', { body: v, token: null }),
    onSuccess: (r) => { queryClient.clear(); session.set(r); },
  });
}

/** Waiter or chef: phone + PIN */
export function usePinLogin() {
  const { api, session, queryClient } = useCore();
  return useMutation({
    mutationFn: (v: { phone: string; pin: string }) => api<LoginResult>('/auth/pin', { body: v, token: null }),
    onSuccess: (r) => { queryClient.clear(); session.set(r); },
  });
}

/** Signs out (the saved sign-in is forgotten even if the server cannot be reached) */
export function useLogout() {
  const { api, session, queryClient } = useCore();
  return useMutation({
    mutationFn: () => api<SessionOk>('/auth/logout', { body: {} }).catch(() => undefined),
    onSettled: () => { session.clear(); queryClient.clear(); },
  });
}
