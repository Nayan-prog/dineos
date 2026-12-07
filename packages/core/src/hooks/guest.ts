import { useMemo } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { GuestItemRecord, GuestOk, GuestOrderResult, GuestSession, GuestStartResult, GuestTable, GuestVerifyResult } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { invalidate } from './util';

/** A saved guest sign-in for one table QR (kept on this device) */
export function useGuestAuth(qr: string) {
  const { guestSession } = useCore();
  return useMemo(() => ({ get: () => guestSession.get(qr), save: (token: string, name: string) => guestSession.set(qr, { token, name }), clear: () => guestSession.clear(qr) }), [guestSession, qr]);
}

/** What the QR opens: the table, the restaurant and its menu */
export function useGuestTable(qr: string) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.guestTable(qr), queryFn: () => api<GuestTable>(`/guest/table/${qr}`, { token: null }) });
}

/** Send the sign-in code to a phone number */
export function useGuestStart(qr: string) {
  const { api } = useCore();
  return useMutation({ mutationFn: (phone: string) => api<GuestStartResult>(`/guest/table/${qr}/start`, { body: { phone: phone.replace(/\s/g, '') }, token: null }) });
}

/** Check the code. Gives the guest token. */
export function useGuestVerify(qr: string) {
  const { api } = useCore();
  return useMutation({ mutationFn: (v: { phone: string; code: string; name?: string }) => api<GuestVerifyResult>(`/guest/table/${qr}/verify`, { body: v, token: null }) });
}

/** The guest's table session: dishes, their status, paid or not */
export function useGuestSession(token: string | null) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.guestSession(token), queryFn: () => api<GuestSession>('/guest/me/session', { token }), enabled: !!token, retry: false });
}

/** Everything a guest can do once signed in */
export function useGuestActions(token: string | null) {
  const { api, queryClient: qc } = useCore();
  const g = <T,>(path: string, body?: unknown, method?: string) => api<T>(path, { body, token, method });
  const refresh = () => invalidate(qc, qk.guestSession(token));
  return {
    setName: useMutation({ mutationFn: (name: string) => g<GuestOk>('/guest/me/name', { name }) }),
    setGuests: useMutation({ mutationFn: (count: number) => g<GuestOk>('/guest/me/guests', { count }), onSuccess: refresh }),
    order: useMutation({ mutationFn: (items: Record<string, unknown>[]) => g<GuestOrderResult>('/guest/me/orders', { items }), onSuccess: refresh }),
    changeItem: useMutation({ mutationFn: (v: { id: number; qty: number }) => g<GuestItemRecord>(`/guest/me/items/${v.id}`, { qty: v.qty }, 'PATCH'), onSuccess: refresh }),
    cancelItem: useMutation({ mutationFn: (id: number) => g<GuestOk>(`/guest/me/items/${id}`, undefined, 'DELETE'), onSuccess: refresh }),
    callWaiter: useMutation({ mutationFn: (note?: string) => g<GuestOk>('/guest/me/call', { note: note ?? '' }) }),
    requestBill: useMutation({ mutationFn: (method: 'cash' | 'upi' | 'card') => g<GuestOk>('/guest/me/bill', { method }), onSuccess: refresh }),
  };
}

/** Same as useGuestActions().callWaiter, as its own hook */
export function useCallWaiter(token: string | null) { return useGuestActions(token).callWaiter; }
/** Same as useGuestActions().requestBill, as its own hook */
export function useRequestBill(token: string | null) { return useGuestActions(token).requestBill; }
/** Same as useGuestActions().order, as its own hook */
export function useGuestOrder(token: string | null) { return useGuestActions(token).order; }
