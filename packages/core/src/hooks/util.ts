import type { QueryClient } from '@tanstack/react-query';
import { qk } from '../keys';

/** Options every query hook accepts */
export type QueryOpts = { enabled?: boolean; refetchInterval?: number | false };

/** Marks these queries stale so the screens showing them refetch */
export function invalidate(qc: QueryClient, ...keys: (readonly unknown[])[]) {
  for (const queryKey of keys) qc.invalidateQueries({ queryKey: queryKey as unknown[] });
}

/** After something changes on the floor (an order, a dish status, a bill): every screen that shows service data */
export const afterService = (qc: QueryClient) =>
  invalidate(qc, qk.orders(), qk.dashboard(), qk.kitchenQueue(), qk.done(), qk.tables(), ['table'], qk.tasks(), qk.activity(), qk.bills(), ['bill'], qk.myStats());

/** Query string from an object: skips empty values. '' when there is nothing. */
export const qs = (o?: Record<string, unknown>) => {
  const p = Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return p.length ? '?' + p.join('&') : '';
};
