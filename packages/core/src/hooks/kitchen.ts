import { useMutation, useQuery } from '@tanstack/react-query';
import type { DoneList, KitchenClaimResult, KitchenOk, KitchenQueue, KitchenStockChange, StockList } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { afterService, invalidate, type QueryOpts } from './util';
import { useSession } from './session';
import { useBreak } from './team';

/** The station queue: waiting, cooking, ready, my chefs. Chefs get their own station; managers pass a station id. */
export function useKitchenQueue(stationId?: number, opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({
    queryKey: qk.kitchenQueue(stationId), queryFn: () => api<KitchenQueue>('/kitchen/queue' + (stationId !== undefined ? `?station=${stationId}` : '')),
    enabled: opts.enabled, refetchInterval: opts.refetchInterval,
  });
}

/**
 * The chef's whole state in one place (header + pages): the shared station queue plus my own capacity and break.
 * `full` is true when I am cooking as many dishes as I may at once.
 */
export function useChef(enabled = true) {
  const { staff: me } = useSession();
  const queue = useKitchenQueue(undefined, { enabled, refetchInterval: 15000 });
  const brk = useBreak();
  const d = queue.data;
  const onBreak: boolean = d?.chefs.find((c) => c.id === me?.id)?.onBreak ?? false;
  const limit: number = d?.me?.maxParallel ?? 4;
  const mine: number = d ? d.cooking.filter((i) => i.claimedBy === me?.id).length : 0;
  return { me: me!, queue, d, onBreak, limit, mine, full: mine >= limit, toggleBreak: () => brk.set(!onBreak), sub: d ? `${d.station.name} station` : ' ' };
}

/** Start cooking: the dishes move to "cooking" on screen at once and go back if the server refuses (at most 10 at a time) */
export function useClaimItems() {
  const { api, queryClient: qc } = useCore();
  const { staff: me } = useSession();
  return useMutation({
    mutationFn: (ids: number[]) => api<KitchenClaimResult>('/kitchen/claim', { body: { ids: ids.slice(0, 10) } }),
    onMutate: async (ids: number[]) => {
      await qc.cancelQueries({ queryKey: qk.kitchenQueue() });
      const prev = qc.getQueriesData<KitchenQueue>({ queryKey: qk.kitchenQueue() });
      qc.setQueriesData<KitchenQueue>({ queryKey: qk.kitchenQueue() }, (old) => {
        if (!old?.waiting) return old;
        const moved = old.waiting.filter((i) => ids.slice(0, 10).includes(i.id)).map((i) => ({ ...i, status: 'cooking' as const, claimedBy: me?.id ?? null, claimedAt: new Date().toISOString(), chef: me?.name ?? null }));
        return { ...old, waiting: old.waiting.filter((i) => !ids.slice(0, 10).includes(i.id)), cooking: [...old.cooking, ...moved] };
      });
      return { prev };
    },
    onError: (_e, _ids, ctx) => { ctx?.prev.forEach(([k, v]) => qc.setQueryData(k, v)); },
    onSettled: () => afterService(qc),
  });
}

/** Food is ready: one dish id or several. Moves to "ready" on screen at once and goes back if the server refuses. */
export function useMarkReady() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (ids: number | number[]) => Promise.all([ids].flat().map((id) => api<KitchenOk>(`/kitchen/items/${id}/ready`, { body: {} }))),
    onMutate: async (raw: number | number[]) => {
      const ids = [raw].flat();
      await qc.cancelQueries({ queryKey: qk.kitchenQueue() });
      const prev = qc.getQueriesData<KitchenQueue>({ queryKey: qk.kitchenQueue() });
      qc.setQueriesData<KitchenQueue>({ queryKey: qk.kitchenQueue() }, (old) => {
        if (!old?.cooking) return old;
        const moved = old.cooking.filter((i) => ids.includes(i.id)).map((i) => ({ ...i, status: 'ready' as const, readyAt: new Date().toISOString() }));
        return { ...old, cooking: old.cooking.filter((i) => !ids.includes(i.id)), ready: [...old.ready, ...moved] };
      });
      return { prev };
    },
    onError: (_e, _ids, ctx) => { ctx?.prev.forEach(([k, v]) => qc.setQueryData(k, v)); },
    onSettled: () => afterService(qc),
  });
}

/** What this chef finished today */
export function useDoneToday(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.done(), queryFn: () => api<DoneList>('/kitchen/done'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** Every dish with whether it is in stock (the stock screen) */
export function useStock(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.stock(), queryFn: () => api<StockList>('/kitchen/stock'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** Mark a dish in or out of stock */
export function useStockToggle() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (v: { id: number; available: boolean }) => api<KitchenStockChange>(`/kitchen/dishes/${v.id}/stock`, { method: 'PATCH', body: { available: v.available } }),
    onSuccess: () => invalidate(qc, qk.stock(), qk.menu(), qk.activity(), ['g-table']),
  });
}

