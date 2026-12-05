import { useMutation, useQuery } from '@tanstack/react-query';
import { useCore } from '../provider';
import { qk } from '../keys';
import { invalidate, type QueryOpts } from './util';
import { useSession } from './session';

/** All staff of this restaurant */
export function useStaff(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.staff(), queryFn: () => api('/team/staff'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** Add, change and assign sections for staff (the manager's actions) */
export function useStaffMutations() {
  const { api, queryClient: qc } = useCore();
  const done = () => invalidate(qc, qk.staff(), qk.tables(), qk.kitchenQueue(), qk.dashboard(), qk.me());
  return {
    create: useMutation({ mutationFn: (body: Record<string, unknown>) => api('/team/staff', { body }), onSuccess: done }),
    update: useMutation({ mutationFn: (v: { id: number; body: Record<string, unknown> }) => api(`/team/staff/${v.id}`, { method: 'PATCH', body: v.body }), onSuccess: done }),
    assignTables: useMutation({ mutationFn: (v: { id: number; tableIds: number[] }) => api(`/team/staff/${v.id}/tables`, { method: 'PUT', body: { tableIds: v.tableIds } }), onSuccess: done }),
  };
}

/** Shifts and sections: the staff list with their stations, areas and tables, and the actions to change them */
export function useShifts(opts: QueryOpts = {}) {
  const staff = useStaff(opts);
  const m = useStaffMutations();
  return { staff, list: (staff.data?.staff ?? []) as any[], ...m };
}

/**
 * My own break. Going on or off break shows at once and goes back if the server refuses.
 * Works even when the restaurant has the shifts feature off.
 */
export function useBreak() {
  const { api, queryClient: qc } = useCore();
  const { staff: me } = useSession();
  const meQ = useQuery({ queryKey: qk.me(), queryFn: () => api('/auth/me'), enabled: !!me });
  const m = useMutation({
    mutationFn: (onBreak: boolean) => api(`/team/staff/${me!.id}`, { method: 'PATCH', body: { onBreak } }),
    onMutate: async (onBreak: boolean) => {
      await qc.cancelQueries({ queryKey: qk.me() }); await qc.cancelQueries({ queryKey: qk.kitchenQueue() });
      const prevMe = qc.getQueryData(qk.me()); const prevQueue = qc.getQueriesData({ queryKey: qk.kitchenQueue() });
      qc.setQueryData(qk.me(), (old: any) => (old ? { ...old, staff: { ...old.staff, onBreak } } : old));
      qc.setQueriesData({ queryKey: qk.kitchenQueue() }, (old: any) => (old?.chefs ? { ...old, chefs: old.chefs.map((c: any) => (c.id === me!.id ? { ...c, onBreak } : c)) } : old));
      return { prevMe, prevQueue };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prevMe) qc.setQueryData(qk.me(), ctx.prevMe); ctx?.prevQueue.forEach(([k, v]) => qc.setQueryData(k, v)); },
    onSettled: () => invalidate(qc, qk.me(), qk.kitchenQueue(), qk.tables(), qk.tasks(), qk.staff(), qk.dashboard(), qk.activity()),
  });
  const onBreak: boolean = meQ.data?.staff.onBreak ?? me?.onBreak ?? false;
  // set and toggle take the usual per-call options ({ onSuccess, onError }) for toasts and the like. A click event passed by mistake is ignored.
  type Once = Parameters<typeof m.mutate>[1];
  const once = (o?: Once): Once => (o && (o.onSuccess || o.onError || o.onSettled) ? o : undefined);
  return { onBreak, set: (on: boolean, o?: Once) => m.mutate(on, once(o)), toggle: (o?: Once) => m.mutate(!onBreak, once(o)), isPending: m.isPending, error: m.error as Error | null };
}
