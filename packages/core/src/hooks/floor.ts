import { useMutation, useQuery } from '@tanstack/react-query';
import { useCore } from '../provider';
import { qk } from '../keys';
import { tableRange } from '../format';
import { afterService, invalidate, type QueryOpts } from './util';
import { useBreak } from './team';
import { useSession } from './session';

/** Every table with its state (free, seated, food ready, bill asked...). A waiter gets only their own. */
export function useTables(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.tables(), queryFn: () => api('/floor/tables'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** One table: its session, guests, dishes and QR link */
export function useTableDetail(id: number | string | undefined, opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.table(id ?? 0), queryFn: () => api(`/floor/tables/${id}`), enabled: id !== undefined && opts.enabled !== false, refetchInterval: opts.refetchInterval });
}

/** A waiter's tables, area and break (shared by the header and the waiter pages) */
export function useWaiterTables(enabled = true) {
  const { staff: me } = useSession();
  const tables = useTables({ enabled });
  const brk = useBreak();
  const list: any[] = tables.data?.tables ?? [];
  return { me: me!, tables, list, onBreak: brk.onBreak, toggleBreak: () => brk.toggle(), sub: list.length ? `Tables ${tableRange(list.map((t) => t.code))} · ${list[0].area}` : 'No tables assigned' };
}

/** Open alerts (food ready, guest calls, bill asks) with who has them */
export function useAlerts(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.tasks(), queryFn: () => api('/team/tasks'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** "On it" or "Done" on an alert. Shows at once and goes back if someone else took it first. */
export function useTakeTask() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (v: { id: number; what: 'take' | 'done' }) => api(`/team/tasks/${v.id}/${v.what}`, { body: {} }),
    onMutate: async ({ id, what }) => {
      await qc.cancelQueries({ queryKey: qk.tasks() });
      const prev = qc.getQueryData(qk.tasks());
      qc.setQueryData(qk.tasks(), (old: any) => (old ? { ...old, tasks: old.tasks.map((t: any) => (t.id === id ? (what === 'take' ? { ...t, status: 'taken', mine: true } : { ...t, status: 'done' }) : t)) } : old));
      return { prev };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(qk.tasks(), ctx.prev); },
    onSettled: () => invalidate(qc, qk.tasks(), qk.tables(), ['table'], qk.dashboard(), qk.activity()),
  });
}

/** Seat guests at a table (opens its session) */
export function useOpenSession() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (v: { tableId: number; guestCount: number }) => api('/floor/sessions', { body: v }),
    onSuccess: () => afterService(qc),
  });
}

/** Add a table, change one, or give it a new QR code */
export function useTableMutations() {
  const { api, queryClient: qc } = useCore();
  const done = () => invalidate(qc, qk.tables(), ['table'], qk.dashboard());
  return {
    create: useMutation({ mutationFn: (body: Record<string, unknown>) => api('/floor/tables', { body }), onSuccess: done }),
    update: useMutation({ mutationFn: (v: { id: number; body: Record<string, unknown> }) => api(`/floor/tables/${v.id}`, { method: 'PATCH', body: v.body }), onSuccess: done }),
    newQr: useMutation({ mutationFn: (id: number) => api(`/floor/tables/${id}`, { method: 'PATCH', body: { newQr: true } }), onSuccess: done }),
  };
}
