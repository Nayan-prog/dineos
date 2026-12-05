import { useQuery } from '@tanstack/react-query';
import type { Branding, Feature, Features } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';

export type Tenant = { name: string; slug: string; plan: string; features: Features; branding: Branding };

/** The restaurant behind this address: name, plan, which features are on, branding */
export function useTenant() {
  const { api } = useCore();
  return useQuery({ queryKey: qk.tenant(), queryFn: () => api<Tenant>('/tenant'), staleTime: 60_000 });
}

/** Is this feature on for this restaurant? True until the answer arrives, so nothing flickers away while loading. */
export function useFeature(name: Feature): boolean {
  const t = useTenant();
  return t.data ? !!t.data.features[name] : true;
}
