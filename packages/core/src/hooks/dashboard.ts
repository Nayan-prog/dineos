import { useQuery } from '@tanstack/react-query';
import type { Dashboard } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import type { QueryOpts } from './util';
import { useKitchenQueue } from './kitchen';
import { useStations } from './manage';

/** The manager's dashboard for today (days = 1) or the last 7 / 28 days */
export function useDashboard(days = 1, opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.dashboard(days), queryFn: () => api<Dashboard>(`/manage/dashboard?days=${days}`), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** Station queues for managers: the stations, today's dashboard figures and one station's queue */
export function useStationQueues(stationId?: number, opts: QueryOpts = {}) {
  const stations = useStations(opts);
  const dashboard = useDashboard(1, opts);
  const queue = useKitchenQueue(stationId, { ...opts, enabled: stationId !== undefined && opts.enabled !== false });
  return { stations, dashboard, queue };
}
