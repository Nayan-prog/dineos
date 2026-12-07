import { useMutation, useQuery } from '@tanstack/react-query';
import type { FloorOk, Order, OrderItem, OrderList, TableDetail } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { afterService, qs, type QueryOpts } from './util';

/** Orders with their dishes (newest first) */
export function useOrders(filters?: Record<string, unknown>, opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.orders(filters), queryFn: () => api<OrderList>('/floor/orders' + qs(filters)), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** One dish line out of the orders list */
export function useOrderDetail(orderId: number | undefined, opts: QueryOpts = {}) {
  const orders = useOrders(undefined, opts);
  const list: OrderItem[] = orders.data ?? [];
  return Object.assign(orders, { order: list.find((o) => o.id === orderId) });
}

/** Send an order to the kitchen: { sessionId, items: [{ dishId, qty, guestNo, spice, options, note }] } */
export function usePlaceOrder() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (v: { sessionId: number; items: Record<string, unknown>[] }) => api<Order>('/floor/orders', { body: v }),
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
      mutationFn: (itemId: number) => api<FloorOk>(`/floor/items/${itemId}/served`, { body: {} }),
      onMutate: async (itemId: number) => {
        await qc.cancelQueries({ queryKey: ['table'] });
        const prev = qc.getQueriesData<TableDetail>({ queryKey: ['table'] });
        qc.setQueriesData<TableDetail>({ queryKey: ['table'] }, (old) => (old?.items ? { ...old, items: old.items.map((i) => (i.id === itemId ? { ...i, status: 'served' as const } : i)) } : old));
        return { prev };
      },
      onError: (_e, _id, ctx) => { ctx?.prev.forEach(([k, v]) => qc.setQueryData(k, v)); },
      onSettled: done,
    }),
    cancel: useMutation({ mutationFn: (v: { id: number; reason?: string }) => api<FloorOk>(`/floor/items/${v.id}/cancel`, { body: v.reason ? { reason: v.reason } : {} }), onSuccess: done }),
    release: useMutation({ mutationFn: (id: number) => api<unknown>(`/kitchen/items/${id}/release`, { body: {} }), onSuccess: done }),
  };
}
