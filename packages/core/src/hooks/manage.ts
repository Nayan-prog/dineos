import { useMutation, useQuery } from '@tanstack/react-query';
import type { Area, RestaurantSettings, Station } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { invalidate, type QueryOpts } from './util';

/** Restaurant settings: name, address, tax, alert timings */
export function useSettings(opts: QueryOpts = {}) {
  const { api, queryClient: qc } = useCore();
  const q = useQuery({ queryKey: qk.settings(), queryFn: () => api<RestaurantSettings>('/team/restaurant'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<RestaurantSettings>('/team/restaurant', { method: 'PATCH', body }),
    onSuccess: () => invalidate(qc, qk.settings(), qk.me(), qk.tenant(), qk.staff(), qk.dashboard()),
  });
  return Object.assign(q, { save });
}

/** Floor areas (Main hall, Terrace...) and adding one */
export function useAreas(opts: QueryOpts = {}) {
  const { api, queryClient: qc } = useCore();
  const q = useQuery({ queryKey: qk.areas(), queryFn: () => api<Area[]>('/floor/areas'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
  const add = useMutation({ mutationFn: (name: string) => api<Area>('/floor/areas', { body: { name } }), onSuccess: () => invalidate(qc, qk.areas(), qk.tables()) });
  return Object.assign(q, { add });
}

/** Kitchen stations (Tandoor, Curry...) */
export function useStations(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.stations(), queryFn: () => api<Station[]>('/kitchen/stations'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}
