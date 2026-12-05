import { useQuery } from '@tanstack/react-query';
import { useCore } from '../provider';
import { qk } from '../keys';
import type { QueryOpts } from './util';

/** Sales, busiest hours, best dishes (owner and manager) */
export function useAnalytics(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.analytics(), queryFn: () => api('/manage/analytics'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}
