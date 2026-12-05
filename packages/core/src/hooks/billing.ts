import { useMutation, useQuery } from '@tanstack/react-query';
import type { Bill, BillList, PayResult } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { afterService, type QueryOpts } from './util';

/** Paid bills (owner and manager) */
export function useBills(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.bills(), queryFn: () => api<BillList>('/floor/bills'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** The bill of one table session: dishes, tax, total */
export function useBill(sessionId: number | undefined, opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.bill(sessionId ?? 0), queryFn: () => api<Bill>(`/floor/sessions/${sessionId}/bill`), enabled: sessionId !== undefined && opts.enabled !== false, refetchInterval: opts.refetchInterval });
}

/** Take payment and close the table. `discount` is in paise. */
export function usePayBill() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: (v: { sessionId: number; method: string; discount?: number }) => api<PayResult>(`/floor/sessions/${v.sessionId}/pay`, { body: v.discount !== undefined ? { method: v.method, discount: v.discount } : { method: v.method } }),
    onSuccess: () => afterService(qc),
  });
}
