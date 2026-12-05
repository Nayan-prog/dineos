import { useMutation, useQuery } from '@tanstack/react-query';
import type { Category, DishRecord, MenuCategory } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { invalidate, type QueryOpts } from './util';

/** The menu: categories with their dishes */
export function useMenu(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.menu(), queryFn: () => api<MenuCategory[]>('/floor/menu'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** Add or change a dish (price, station, category, options, spice) */
export function useDishMutations() {
  const { api, queryClient: qc } = useCore();
  const done = () => invalidate(qc, qk.menu(), qk.stock());
  return {
    create: useMutation({ mutationFn: (body: Record<string, unknown>) => api<DishRecord>('/manage/dishes', { body }), onSuccess: done }),
    update: useMutation({ mutationFn: (v: { id: number; body: Record<string, unknown> }) => api<DishRecord>(`/manage/dishes/${v.id}`, { method: 'PATCH', body: v.body }), onSuccess: done }),
  };
}

/** Add a menu category */
export function useCategoryMutations() {
  const { api, queryClient: qc } = useCore();
  return { create: useMutation({ mutationFn: (name: string) => api<Category>('/manage/categories', { body: { name } }), onSuccess: () => invalidate(qc, qk.menu(), qk.stock()) }) };
}
