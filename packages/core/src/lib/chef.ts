// Chef screens: pure helpers (no React data, no DOM) and the few hooks only chefs use.
import { useQuery } from '@tanstack/react-query';
import type { ActivityEntry, ActivityList, DoneRow, KitchenItem, KitchenOther, KitchenQueue } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import type { QueryOpts } from '../hooks/util';

/** The activity log (newest first), for the "a dish was cancelled" stop notice */
export function useChefActivity(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.activity(), queryFn: () => api<ActivityList>('/team/activity'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

export type ChefTicket = { tableId: number; table: string; orderId: number; waiter: string | null; area: string; guests: number; items: KitchenItem[]; oldest: string; target: number };

/** A ticket = every dish of one table in the same state. */
export function chefTickets(items: KitchenItem[]): ChefTicket[] {
  const by = new Map<number, ChefTicket>();
  for (const i of items) {
    const t = by.get(i.tableId);
    if (!t) by.set(i.tableId, { tableId: i.tableId, table: i.table, orderId: i.orderId, waiter: i.waiter, area: i.area, guests: i.guests, items: [i], oldest: i.createdAt, target: i.prepMinutes });
    else { t.items.push(i); if (new Date(i.createdAt) < new Date(t.oldest)) t.oldest = i.createdAt; t.target = Math.max(t.target, i.prepMinutes); }
  }
  return [...by.values()];
}

/** "Spicy · No onion · note" for a dish */
export const chefDishNote = (i: Pick<KitchenItem, 'spice' | 'options' | 'note'>) => [i.spice, ...(i.options ?? []), i.note].filter(Boolean).join(' · ');

/** Minutes it took to cook a finished dish */
export const chefPrepMinutes = (r: Pick<DoneRow, 'claimedAt' | 'readyAt'>) => (r.claimedAt && r.readyAt ? Math.max(0, Math.round((new Date(r.readyAt).getTime() - new Date(r.claimedAt).getTime()) / 60000)) : 0);

/** Dishes made, average prep minutes, % on time, from the "done today" rows */
export function chefDoneStats(rows: DoneRow[]) {
  const prep = chefPrepMinutes;
  const made = rows.reduce((a, r) => a + r.qty, 0);
  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + prep(r), 0) / rows.length) : 0;
  const onTime = rows.length ? Math.round((rows.filter((r) => prep(r) <= r.prepMinutes).length / rows.length) * 100) : 0;
  return { made, avg, onTime, prep };
}

/** Desktop "cook together": the same dish waiting for 2+ dishes. [name, items][] */
export function chefBatches(waiting: KitchenItem[]): [string, KitchenItem[]][] {
  const groups = new Map<string, KitchenItem[]>();
  for (const i of waiting) groups.set(i.name, [...(groups.get(i.name) ?? []), i]);
  return [...groups.entries()].filter(([, l]) => l.length > 1);
}

/** Phone "start together": the same dish waiting at 2+ tables */
export function chefTableBatches(waiting: KitchenItem[]): [string, KitchenItem[]][] {
  const by = new Map<string, KitchenItem[]>();
  for (const i of waiting) by.set(i.name, [...(by.get(i.name) ?? []), i]);
  return [...by.entries()].filter(([, l]) => new Set(l.map((x) => x.tableId)).size > 1);
}

/** Can the chef start this many more dishes? (not on break, and within the limit at once) */
export const chefCanStart = (onBreak: boolean, mine: number, count: number, limit: number) => !onBreak && mine + count <= limit;

/** Warning for a waiting dish: ['Remake'|'Late soon'|'', colour] */
export function chefWaitingFlag(i: Pick<KitchenItem, 'remake' | 'createdAt' | 'prepMinutes'>, minsSince: (d: string) => number): [string, string] {
  return i.remake ? ['Remake', 'var(--color-red)'] : minsSince(i.createdAt) > i.prepMinutes * 0.7 ? ['Late soon', 'var(--color-amber)'] : ['', 'var(--color-dim)'];
}

/** The newest "dish cancelled" notice from the last 10 minutes that the chef has not dismissed yet */
export const chefStopNotice = (activity: ActivityEntry[] | undefined, ackedId: number) =>
  (activity ?? []).find((a) => a.kind === 'void' && a.id > ackedId && Date.now() - new Date(a.createdAt).getTime() < 10 * 60000);

/** Everything the ticket screen shows about one table's dishes */
export function chefTicketSummary(d: KitchenQueue, tableId: number, meId: number) {
  const all: KitchenItem[] = [...d.waiting, ...d.cooking, ...d.ready].filter((i) => i.tableId === tableId);
  if (all.length === 0) return null;
  const active = all.filter((i) => i.status !== 'ready');
  const target = Math.max(...all.map((i) => i.prepMinutes));
  const placed = new Date(Math.min(...all.map((i) => new Date(i.createdAt).getTime())));
  const secs = Math.max(0, Math.round((Date.now() - placed.getTime()) / 1000));
  const late = Math.floor(secs / 60) - target;
  return {
    all, first: all[0], active, target, placed, secs, late, over: active.length > 0 && late > 0,
    others: (d.others ?? []).filter((o) => o.tableId === tableId) as KitchenOther[],
    mineActive: active.filter((i) => i.status === 'cooking' && i.claimedBy === meId),
    barPct: Math.min(100, (secs / 60 / target) * 100),
  };
}

/** Dishes made in each of the last 6 hours: { hours: [h...], per: [n...], max } */
export function chefDishesPerHour(rows: DoneRow[], now = new Date()) {
  const hours = Array.from({ length: 6 }, (_, i) => (now.getHours() - 5 + i + 24) % 24);
  const per = hours.map((h) => rows.filter((r) => r.readyAt && new Date(r.readyAt).getHours() === h).reduce((a, r) => a + r.qty, 0));
  return { hours, per, max: Math.max(1, ...per) };
}

/** "9a" / "3p" */
export const chefHourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`;

/** How far through tonight's 6 PM to 11 PM shift we are (0 to 100) */
export function chefShiftProgress(now = new Date()) {
  const START = 18 * 60, END = 23 * 60;
  const m = now.getHours() * 60 + now.getMinutes();
  return Math.max(0, Math.min(100, ((m - START) / (END - START)) * 100));
}

/** Exact cook minutes of a finished dish (not rounded until shown) */
const cookMinutesExact = (d: Pick<DoneRow, 'claimedAt' | 'readyAt'>) => (new Date(d.readyAt ?? 0).getTime() - new Date(d.claimedAt ?? 0).getTime()) / 60000;
/** Rounded cook minutes of one finished dish */
export const chefCookMinutes = (d: Pick<DoneRow, 'claimedAt' | 'readyAt'>) => Math.round(cookMinutesExact(d));
/** Average cook minutes over all finished dishes (0 when none) */
export const chefAvgCookMinutes = (rows: Pick<DoneRow, 'claimedAt' | 'readyAt'>[]) => (rows.length ? Math.round(rows.reduce((a, d) => a + cookMinutesExact(d), 0) / rows.length) : 0);
