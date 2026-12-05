import { useEffect, useState } from 'react';
import { rt } from '../runtime';

/** Re-renders the screen every `ms` (15 s by default) so labels like "5 min ago" stay fresh */
export function useTick(ms = 15000) {
  const [, set] = useState(0);
  useEffect(() => { const i = rt.setInterval(() => set((x) => x + 1), ms); return () => rt.clearInterval(i); }, [ms]);
}
