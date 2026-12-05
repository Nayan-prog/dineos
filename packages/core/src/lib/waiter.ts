// Waiter screens: pure helpers (rules and numbers behind the screens) and the hooks only they use.
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCore } from '../provider';
import { qk } from '../keys';
import { afterService } from '../hooks/util';
import type { Dish, ItemStatus, MenuCategory, Order, OrderItem, Session, Table } from '@dineos/shared';
import { mins } from '../format';

/** An alert as the waiter screens read it (same shape as the team alerts reply) */
export type FloorAlert = {
  id: number; kind: 'food_ready' | 'call' | 'bill'; detail: string; level: number; status: 'open' | 'taken' | 'done'; table: string; tableId: number; areaId: number | null;
  assignedTo: number | null; takenBy: number | null; createdAt: string; escalatedAt: string | null; sessionId: number | null;
  assignedName: string | null; takenName: string | null; mine: boolean; ownTable: boolean;
};
export type FloorRules = { areaSecs: number; managerSecs: number };
export type FloorAlertList = { rules: FloorRules; tasks: FloorAlert[] };
/** My numbers for the profile page */
export type FloorMyStats = { tablesServed: number; ordersTaken: number; avgServeMin: number };

/** My numbers for the profile page (tables served, orders taken, average serve time) */
export function useMyStats() {
  const { api } = useCore();
  return useQuery({ queryKey: qk.myStats(), queryFn: () => api<FloorMyStats>('/team/stats/me') });
}

/**
 * Send an order from the waiter's screen. Seats guests first when the table has no session yet (or the waiter changed the guest count),
 * then places the order. `items` are { dishId, qty, guestNo, spice, options, note }.
 */
export function useSendOrder() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: async (v: { tableId: number; sessionId: number | null | undefined; reseat: boolean; guestCount: number; items: Record<string, unknown>[] }) => {
      let sessionId = v.sessionId;
      if (!sessionId || v.reseat) sessionId = (await api<Session>('/floor/sessions', { body: { tableId: v.tableId, guestCount: v.guestCount } })).id;
      return api<Order>('/floor/orders', { body: { sessionId, items: v.items } });
    },
    onSuccess: () => afterService(qc),
  });
}

// ---------- alerts ----------
export type TaskGroups = { all: FloorAlert[]; open: FloorAlert[]; mine: FloorAlert[]; others: FloorAlert[]; done: FloorAlert[] };
/** Splits the alert list: waiting for someone, mine, taken by others, finished */
export function taskGroups(tasks: FloorAlertList | undefined): TaskGroups {
  const all: FloorAlert[] = tasks?.tasks ?? [];
  return {
    all,
    open: all.filter((t) => t.status === 'open'),
    mine: all.filter((t) => t.status === 'taken' && t.mine),
    others: all.filter((t) => t.status === 'taken' && !t.mine),
    done: all.filter((t) => t.status === 'done'),
  };
}

export type Tone = 'dim' | 'amber' | 'red';
/** Where an alert is in its hand-off chain, for the desktop rows */
export function taskOrigin(t: FloorAlert, rules: FloorRules): [string, Tone] {
  const first = t.assignedName?.split(' ')[0] ?? 'nobody';
  if (t.level === 0) return [`Your table · passes on in ${Math.max(0, rules.areaSecs - Math.round((Date.now() - new Date(t.createdAt).getTime()) / 1000))} s`, 'dim'];
  if (t.ownTable) return ['Your table · now with the whole area', 'amber'];
  if (t.level === 2) return [`Passed on from ${first} · manager alerted`, 'red'];
  return [`Passed on from ${first} · no reply in time`, 'amber'];
}
/** Where an alert is in its hand-off chain, for the phone alerts page */
export function alertOriginPhone(t: FloorAlert): [string, Tone] {
  if (t.level === 0) return ['Your table', 'dim'];
  if (t.ownTable) return ['Your table · now with the whole area', 'amber'];
  return [`Passed on from ${t.assignedName?.split(' ')[0] ?? 'nobody'}${t.level === 2 ? ' · manager alerted' : ' · no reply in time'}`, 'amber'];
}
/** Short origin note on a phone home card ('' for your own table, still waiting) */
export const homeOrigin = (t: FloorAlert) => (t.level === 0 ? '' : t.ownTable ? 'Your table' : `Passed on from ${t.assignedName?.split(' ')[0] ?? 'nobody'}`);

export type HomeTab = 'serve' | 'calls' | 'bills' | 'done';
const TAB_OF: Record<string, HomeTab> = { food_ready: 'serve', call: 'calls', bill: 'bills' };
/** Phone home: my alerts per tab */
export function homeTabs(tasks: FloorAlertList | undefined, tab: HomeTab) {
  const g = taskGroups(tasks);
  const mine = g.all.filter((t) => t.status === 'open' || (t.status === 'taken' && t.mine));
  const count = (k: HomeTab) => (k === 'done' ? g.done.length : mine.filter((t) => TAB_OF[t.kind] === k).length);
  const list = tab === 'done' ? [] : mine.filter((t) => TAB_OF[t.kind] === tab);
  return { done: g.done, count, list, openCount: g.open.length };
}
/** Minutes after which an alert shows as late */
export const LATE_MIN = 5;
export const isLateAlert = (createdAt: string | null) => mins(createdAt) >= LATE_MIN;

/** "morning", "afternoon" or "evening" */
export const dayPart = (hour: number) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening');

// ---------- tables ----------
/** The four numbers on the waiter home */
export function waiterTableStats(ts: Table[], openAlerts: number) {
  return {
    inUse: ts.filter((t) => t.state !== 'free').length,
    foodReady: ts.reduce((a, t) => a + t.ready, 0),
    alerts: openAlerts,
    waitingBill: ts.filter((t) => t.state === 'billing').length,
  };
}
/** Busy tables and guests seated numbers for the phone tables page */
export function tablesOverview(list: Table[]) {
  return { busy: list.filter((t) => t.state !== 'free').length, guests: list.reduce((a, t) => a + t.guests, 0), seats: list.reduce((a, t) => a + t.seats, 0) };
}

// ---------- orders page (phone) ----------
export const ORDER_LATE = 20;
/** One row per table with an open session: progress and the latest thing happening there */
export function orderRows(tables: Table[], items: OrderItem[], money: (p: number) => string) {
  return tables.filter((t) => t.sessionId).map((t) => {
    const mine = items.filter((i) => i.tableId === t.id && i.status !== 'cancelled');
    const served = mine.filter((i) => i.status === 'served').length;
    const ready = mine.find((i) => i.status === 'ready');
    const cooking = mine.filter((i) => i.status === 'cooking' || i.status === 'waiting');
    const oldest = [...cooking].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))[0];
    const late = oldest && mins(oldest.createdAt) >= ORDER_LATE;
    const [state, fg]: [string, string] = t.state === 'billing' ? ['Bill asked', '#d6c3ae'] : ready ? ['Food ready', '#7fcfa3'] : late ? ['Late', '#f5c27a'] : oldest ? ['Cooking', '#f5c27a'] : mine.length ? ['All served', '#9cc3fa'] : ['Seated', '#9cc3fa'];
    const latest = t.state === 'billing' ? `${'amount' in t ? money(t.amount) + ' · ' : ''}open the bill` : ready ? `${ready.name} ready · ${mins(ready.createdAt)} min ago` : oldest ? `${oldest.name} ${oldest.status === 'cooking' ? 'cooking' : 'placed'} · ${mins(oldest.createdAt)} min` : mine.length ? 'Everything is served' : 'Nothing ordered yet';
    return { t, state, fg, latest, served, total: mine.length, orderId: mine[0]?.orderId };
  });
}

// ---------- one table (phone) ----------
/** Where the table is in its meal, from its session and dishes */
export function tableMealState(sess: Pick<Session, 'status'> | null | undefined, items: { status: ItemStatus }[]) {
  const live = items.filter((i) => i.status !== 'cancelled');
  return !sess ? 'free' : sess.status === 'billing' ? 'billing' : !live.length ? 'seated' : live.some((i) => i.status === 'ready') ? 'ready' : live.some((i) => i.status === 'waiting' || i.status === 'cooking') ? 'eating' : 'served';
}
export function tableProgress<T extends { status: ItemStatus }>(items: T[]) {
  const live = items.filter((i) => i.status !== 'cancelled');
  const served = live.filter((i) => i.status === 'served').length;
  return { live, served, pct: live.length ? Math.round((served / live.length) * 100) : 0 };
}
/** "Spicy · No onion · note" for a dish line */
export const lineNote = (it: { spice?: string | null; options?: string[]; note?: string }) => [it.spice, ...(it.options ?? []), it.note].filter(Boolean).join(' · ');

// ---------- bill ----------
export const SPLITS = [1, 2, 3, 6];
/** What each guest pays when the bill is split */
export const splitShare = (total: number, ways: number) => Math.ceil(total / ways);

// ---------- profile ----------
const SHIFT_START = 18 * 60, SHIFT_END = 23 * 60; // tonight's shift window shown in the design
/** How far through tonight's shift it is, 0 to 100 */
export function shiftProgress(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  return Math.max(0, Math.min(100, ((m - SHIFT_START) / (SHIFT_END - SHIFT_START)) * 100));
}
/** The three numbers on the profile */
export function statNumbers(s: FloorMyStats | null | undefined): [string, string][] {
  return [['Tables served', s ? String(s.tablesServed) : '–'], ['Orders taken', s ? String(s.ordersTaken) : '–'], ['Avg serve time', s ? `${s.avgServeMin}m` : '–']];
}

// ---------- take order: shared ----------
export type Line = { key: number; dishId: number; name: string; price?: number; qty: number; guestNo: number; spice: string | null; options: string[]; note: string };
/** Every dish of the menu in one list */
export const allDishes = (menu: MenuCategory[] | undefined): Dish[] => (menu ?? []).flatMap((c) => c.dishes);
/** The part of an order line the server needs */
export const toOrderItem = ({ dishId, qty, guestNo, spice, options, note }: Pick<Line, 'dishId' | 'qty' | 'guestNo' | 'spice' | 'options' | 'note'>) => ({ dishId, qty, guestNo, spice, options, note });
/** Guest count to use: what the waiter set, else the guests already at the table, else 2 */
export const guestCountFor = (set: number | null, table: { guests?: number } | null | undefined) => set ?? (table?.guests || 2);

// ---------- take order: desktop ----------
export const filterDishes = (dishes: Dish[], cat: number | 'all', q: string) => dishes.filter((d) => (cat === 'all' || d.categoryId === cat) && d.name.toLowerCase().includes(q.toLowerCase()));
export const cartTotal = (cart: Line[]) => cart.reduce((a, l) => a + (l.price ?? 0) * l.qty, 0);
export const cartCount = (cart: Line[]) => cart.reduce((a, l) => a + l.qty, 0);
export const cartGuestNos = (cart: Line[]) => [...new Set(cart.map((l) => l.guestNo))].sort((a, b) => a - b);

// ---------- take order: phone ----------
export type Mods = { spice: string; opts: string[]; note: string };
export const DEFAULT_MODS: Mods = { spice: 'Medium', opts: [], note: '' };
export const lineKey = (guest: number, dish: number) => `${guest}:${dish}`;
const parseKey = (k: string) => k.split(':').map(Number) as [number, number];

/** The picked quantities that count (guest number within the guests at the table) */
export const pickedLines = (qty: Record<string, number>, guests: number) => Object.entries(qty).filter(([k, n]) => n > 0 && parseKey(k)[0] <= guests);
export const pickedCount = (lines: [string, number][]) => lines.reduce((a, [, n]) => a + n, 0);
export const pickedTotal = (lines: [string, number][], dishOf: (id: number) => Pick<Dish, 'price'> | undefined) => lines.reduce((a, [k, n]) => a + n * (dishOf(parseKey(k)[1])?.price ?? 0), 0);
export const pickedForGuest = (lines: [string, number][], guest: number) => lines.filter(([k]) => parseKey(k)[0] === guest).reduce((a, [, c]) => a + c, 0);
/** "Guest 2" and "Guest 3" etc. for guests with nothing picked yet */
export const guestsWithNothing = (lines: [string, number][], guests: number) => Array.from({ length: guests }, (_, i) => i + 1).filter((n) => pickedForGuest(lines, n) === 0).map((n) => `Guest ${n}`);
/** Short note for a dish: spice, options, the waiter's note */
export const modsSummary = (m: Mods | undefined, dish: { hasSpice?: boolean } | undefined) => (m ? [...(dish?.hasSpice ? [`${m.spice} spicy`] : []), ...m.opts, ...(m.note ? [`“${m.note}”`] : [])].join(' · ') : '');
/** Order items for the server from the picked quantities and their changes */
export function buildOrderItems(lines: [string, number][], mods: Record<number, Mods>, dishOf: (id: number) => { hasSpice?: boolean } | undefined) {
  return lines.map(([k, n]) => {
    const [guestNo, dishId] = parseKey(k);
    const m = mods[dishId] ?? DEFAULT_MODS;
    return { dishId, qty: n, guestNo, spice: dishOf(dishId)?.hasSpice ? m.spice : null, options: m.opts, note: m.note };
  });
}
/** Where else this dish is picked, e.g. "G2 ×1, Shared ×2" */
export function pickedElsewhere(qty: Record<string, number>, dishId: number, who: number, guests: number) {
  return Array.from({ length: guests + 1 }, (_, k) => k).filter((k) => k !== who && (qty[lineKey(k, dishId)] ?? 0) > 0).map((k) => `${k === 0 ? 'Shared' : 'G' + k} ×${qty[lineKey(k, dishId)]}`);
}
/** Guest numbers in the order the "For" chips show them: Guest 1.., then Shared last */
export const forChips = (guests: number) => Array.from({ length: guests + 1 }, (_, n) => (n + 1) % (guests + 1));
/** Guest numbers that have something in the cart */
export const pickedGuestNos = (lines: [string, number][]) => [...new Set(lines.map(([k]) => parseKey(k)[0]))].sort((a, b) => a - b);
export const lineDishId = (k: string) => parseKey(k)[1];
export const lineGuestNo = (k: string) => parseKey(k)[0];
