import type { Feature } from '@dineos/shared';

/**
 * Which plan feature a route needs (null = always available). Used to hide nav entries and to show "Not available on your plan"
 * on a direct visit. Paths are the real URLs (/admin/..., /staff/w/..., /staff/c/..., /t/...).
 */
export function featureForPath(path: string): Feature | null {
  const p = path.replace(/\/+$/, '') || '/';
  const under = (base: string) => p === base || p.startsWith(base + '/');
  if (under('/admin/notifications') || under('/staff/w/notifications') || under('/staff/c/notifications') || under('/staff/w/alerts')) return 'alerts';
  if (under('/admin/kitchen') || under('/admin/stations') || under('/staff/c')) return 'kitchenQueue';
  if (under('/admin/billing') || under('/staff/w/bill')) return 'billing';
  if (under('/admin/analytics')) return 'analytics';
  if (under('/admin/shifts')) return 'shifts';
  if (under('/t')) return 'qrOrdering';
  return null;
}
