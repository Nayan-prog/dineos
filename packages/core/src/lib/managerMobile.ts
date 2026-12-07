// Rules and calculations behind the manager / owner / admin phone screens (pure functions, no React, no DOM).
import type { DashboardKpis, FloorSessionStatus, FloorTableState, ItemStatus, OrderItem, PaidBill, Staff, Table } from '@dineos/shared';
import { can } from '../permissions';

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The admin gets the same dashboard without money; the header says so */
export const isAdminView = (role: string | null | undefined) => role === 'admin';

// ---------- orders ----------
/** Dishes matching a status tab ('all' = every status) and the search text (table, dish or station) */
export function filterOrderItems(data: OrderItem[], tab: string, q: string): OrderItem[] {
  return data.filter((x) => (tab === 'all' || x.status === tab) && (!q || `${x.table} ${x.name} ${x.station}`.toLowerCase().includes(q.toLowerCase())));
}
export const countOrderItems = (data: OrderItem[], status: string) => (status === 'all' ? data.length : data.filter((x) => x.status === status).length);
export const dishesInProgress = (data: OrderItem[]) => data.filter((x) => x.status === 'waiting' || x.status === 'cooking').length;

// ---------- tables ----------
/** The tables of one area with their busy / guests / seats totals */
export function areaTableStats(tables: Table[], areaId: number | undefined) {
  const list: Table[] = tables.filter((x) => x.areaId === areaId);
  return { list, busy: list.filter((x) => x.state !== 'free').length, guests: list.reduce((a, x) => a + x.guests, 0), seats: list.reduce((a, x) => a + x.seats, 0) };
}

/** What the table is doing, from its session and dishes (free, seated, eating, ready, billing, served) */
export function tableStateOf<I extends { status: ItemStatus }>(sess: { status: FloorSessionStatus } | null | undefined, items: I[]): { live: I[]; served: number; state: FloorTableState } {
  const live = items.filter((i) => i.status !== 'cancelled');
  const state = !sess ? 'free' : sess.status === 'billing' ? 'billing' : !live.length ? 'seated' : live.some((i) => i.status === 'ready') ? 'ready' : live.some((i) => i.status === 'waiting' || i.status === 'cooking') ? 'eating' : 'served';
  return { live, served: live.filter((i) => i.status === 'served').length, state };
}

/** Only the owner and manager (and the waiter) can put items on a table; the admin cannot */
export const canOrderFromTable = (role: string | null | undefined) => can(role, 'takeOrder');
/** New QR code for a table: everyone except waiters */
export const canRenewQr = (role: string | null | undefined) => can(role, 'viewAllTables');

/** Next table number: same letters as the last table in the area, next number after the highest ("T14" -> "T15") */
export function suggestTableCode(codesInArea: string[]) {
  const last = codesInArea[codesInArea.length - 1] ?? 'T';
  const prefix = (last.match(/^[A-Za-z]+/) ?? ['T'])[0];
  const max = Math.max(0, ...codesInArea.filter((c) => c.startsWith(prefix)).map((c) => parseInt(c.slice(prefix.length), 10) || 0));
  return `${prefix}${max + 1}`;
}

/** Preview of a table with its chairs, as offsets from the centre of a 176px high box */
export function tablePreview(shape: 'square' | 'round' | 'long', seats: number) {
  const [tw, th, tr] = shape === 'round' ? [96, 96, 48] : shape === 'long' ? [Math.max(120, Math.ceil(seats / 2) * 34), 64, 14] : [seats > 4 ? 110 : 84, 84, 14];
  const chairs: { x: number; y: number }[] = [];
  if (shape === 'round') {
    for (let i = 0; i < seats; i++) { const a = (i / seats) * Math.PI * 2 - Math.PI / 2; chairs.push({ x: Math.cos(a) * 64 - 11, y: Math.sin(a) * 64 - 11 }); }
  } else {
    const top = Math.ceil(seats / 2), bottom = seats - top;
    const row = (n: number, y: number) => { for (let i = 0; i < n; i++) chairs.push({ x: -tw / 2 + ((i + 0.5) * tw) / n - 11, y }); };
    row(top, -th / 2 - 28); row(bottom, th / 2 + 6);
  }
  return { tw, th, tr, chairs };
}

// ---------- billing ----------
/** Today's paid bills and the totals per payment method (method omitted = all) */
export function billsToday(bills: PaidBill[]) {
  const today = bills.filter((b) => new Date(b.paidAt).toDateString() === new Date().toDateString());
  const sum = (m?: string) => today.filter((b) => !m || b.method === m).reduce((a, b) => a + b.total, 0);
  return { today, sum };
}

// ---------- team ----------
export const MANAGEMENT_ROLES: readonly string[] = ['owner', 'manager', 'admin'];
export type StaffFilter = 'all' | 'waiter' | 'chef' | 'mgr';
export const filterStaff = (all: Staff[], role: StaffFilter) => all.filter((p) => role === 'all' || (role === 'mgr' ? MANAGEMENT_ROLES.includes(p.role) : p.role === role));
export const staffOnDuty = (all: Staff[]) => all.filter((p) => p.onDuty && !p.onBreak).length;
export const shiftName = (hour: number) => (hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening');
/** Where a person works: a chef's station, a waiter's area, otherwise "Management" */
export const staffPlace = (p: Pick<Staff, 'role' | 'stationId' | 'areaId'>, stations: { id: number; name: string }[], areas: { id: number; name: string }[]) =>
  p.role === 'chef' ? stations.find((x) => x.id === p.stationId)?.name ?? 'No station' : p.role === 'waiter' ? areas.find((x) => x.id === p.areaId)?.name ?? 'No area' : 'Management';
/** [label, colour] for a person's duty state */
export const staffStatus = (p: Pick<Staff, 'onBreak' | 'onDuty'>): [string, string] => (p.onBreak ? ['On break', 'var(--color-amber)'] : p.onDuty ? ['On duty', 'var(--color-green)'] : ['Off', '#6f6f78']);
export const staffToday = (p: Pick<Staff, 'role' | 'ordersToday' | 'doneToday'>) => (p.role === 'waiter' ? `${p.ordersToday} orders` : p.role === 'chef' ? `${p.doneToday} items` : '—');

// ---------- analytics ----------
export const maxDayRevenue = (days: { revenue: number }[]) => Math.max(1, ...days.map((d) => d.revenue));

// ---------- notifications ----------
/** Where tapping a notification about a table goes (chefs have no table page) */
export function notificationTarget(role: string | null | undefined, tableId: number | undefined) {
  if (!tableId || role === 'chef') return null;
  return { to: role === 'waiter' ? ('/w/table/$id' as const) : ('/tables/$id' as const), id: String(tableId) };
}

// ---------- profile ----------
const SHIFT_START = 18 * 60, SHIFT_END = 23 * 60 + 30; // tonight's shift window shown in the design
/** How far through tonight's shift it is, 0 to 100 */
export function managerShiftProgress(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  return clamp(((m - SHIFT_START) / (SHIFT_END - SHIFT_START)) * 100, 0, 100);
}
export const profileStats = (k: DashboardKpis | null | undefined): [string, string][] => [['Orders today', String(k?.orders ?? '–')], ['Tables in use', k ? `${k.occupied}/${k.tables}` : '–'], ['Avg prep', k ? `${k.avgPrepMinutes}m` : '–']];
