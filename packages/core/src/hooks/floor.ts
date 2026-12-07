import { useMutation, useQuery } from '@tanstack/react-query';
import type { FloorTableRecord, Session, Table, TableDetail, TableList } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { tableRange } from '../format';
import { afterService, invalidate, type QueryOpts } from './util';
import { useBreak } from './team';
import { useSession } from './session';

/** Every table with its state (free, seated, food ready, bill asked...). A waiter gets only their own. */
export function useTables(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.tables(), queryFn: () => api<TableList>('/floor/tables'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** One table: its session, guests, dishes and QR link */
export function useTableDetail(id: number | string | undefined, opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.table(id ?? 0), queryFn: () => api<TableDetail>(`/floor/tables/${id}`), enabled: id !== undefined && opts.enabled !== false, refetchInterval: opts.refetchInterval });
}

/** A waiter's tables, area and break (shared by the header and the waiter pages) */
export function useWaiterTables(enabled = true) {
  const { staff: me } = useSession();
  const tables = useTables({ enabled });
  const brk = useBreak();
  const list: Table[] = tables.data?.tables ?? [];
  return { me: me!, tables, list, onBreak: brk.onBreak, toggleBreak: () => brk.toggle(), sub: list.length ? `Tables ${tableRange(list.map((t) => t.code))} · ${list[0].area}` : 'No tables assigned' };
}

/** Seat guests at a table (opens its session) */
export function useOpenSession() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (v: { tableId: number; guestCount: number }) => api<Session>('/floor/sessions', { body: v }),
    onSuccess: () => afterService(qc),
  });
}

/** Add a table, change one, or give it a new QR code */
export function useTableMutations() {
  const { api, queryClient: qc } = useCore();
  const done = () => invalidate(qc, qk.tables(), ['table'], qk.dashboard());
  return {
    create: useMutation({ mutationFn: (body: Record<string, unknown>) => api<FloorTableRecord>('/floor/tables', { body }), onSuccess: done }),
    update: useMutation({ mutationFn: (v: { id: number; body: Record<string, unknown> }) => api<FloorTableRecord>(`/floor/tables/${v.id}`, { method: 'PATCH', body: v.body }), onSuccess: done }),
    newQr: useMutation({ mutationFn: (id: number) => api<FloorTableRecord>(`/floor/tables/${id}`, { method: 'PATCH', body: { newQr: true } }), onSuccess: done }),
  };
}
