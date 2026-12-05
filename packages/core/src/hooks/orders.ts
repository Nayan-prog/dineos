import { useMutation, useQuery } from '@tanstack/react-query';
import { useCore } from '../provider';
import { qk } from '../keys';
import { afterService, qs, type QueryOpts } from './util';

/** Orders with their dishes (newest first) */
export function useOrders(filters?: Record<string, unknown>, opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.orders(filters), queryFn: () => api('/floor/orders' + qs(filters)), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** One order out of the orders list */
export function useOrderDetail(orderId: number | undefined, opts: QueryOpts = {}) {
  const orders = useOrders(undefined, opts);
  const list: any[] = Array.isArray(orders.data) ? orders.data : (orders.data?.orders ?? []);
  return Object.assign(orders, { order: list.find((o) => o.id === orderId) });
}

/** Send an order to the kitchen: { sessionId, items: [{ dishId, qty, guestNo, spice, options, note }] } */
export function usePlaceOrder() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (v: { sessionId: number; items: Record<string, unknown>[] }) => api('/floor/orders', { body: v }),
    onSuccess: () => afterService(qc),
  });
}

/**
 * Things a person does to one dish: serve it, void it, send it back to the queue.
 * Serving shows at once and goes back if the server refuses.
 */
export function useUpdateItem() {
  const { api, queryClient: qc } = useCore();
  const done = () => afterService(qc);
  return {
    serve: useMutation({
      mutationFn: (itemId: number) => api(`/floor/items/${itemId}/served`, { body: {} }),
      onMutate: async (itemId: number) => {
        await qc.cancelQueries({ queryKey: ['table'] });
        const prev = qc.getQueriesData({ queryKey: ['table'] });
        qc.setQueriesData({ queryKey: ['table'] }, (old: any) => (old?.items ? { ...old, items: old.items.map((i: any) => (i.id === itemId ? { ...i, status: 'served' } : i)) } : old));
        return { prev };
      },
      onError: (_e, _id, ctx) => { ctx?.prev.forEach(([k, v]) => qc.setQueryData(k, v)); },
      onSettled: done,
    }),
    cancel: useMutation({ mutationFn: (v: { id: number; reason?: string }) => api(`/floor/items/${v.id}/cancel`, { body: v.reason ? { reason: v.reason } : {} }), onSuccess: done }),
    release: useMutation({ mutationFn: (id: number) => api(`/kitchen/items/${id}/release`, { body: {} }), onSuccess: done }),
  };
}
