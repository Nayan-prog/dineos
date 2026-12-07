// Helpers for the manager / owner / admin screens (Dashboard, Orders, Kitchen display, Tables, Menu, Staff, Shifts, Billing, Analytics, Settings).
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCore } from '../provider';
import { qk } from '../keys';
import type { ActivityList, Area, Dashboard, Dish, FloorTableRecord, MenuCategory, OrderItem, PaidBill, RestaurantSettings, Staff, Table } from '@dineos/shared';
import { afterService, invalidate, type QueryOpts } from '../hooks/util';

/** The activity log (newest first) */
export function useActivityLog(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.activity(), queryFn: () => api<ActivityList>('/team/activity'), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** Add a table; with `newArea` the area is created first. Resolves to the new table. */
export function useAddTable() {
  const { api, queryClient: qc } = useCore();
  return useMutation({
    mutationFn: async (v: { code: string; seats: number; shape: string; areaId: number; newArea: string; defaultAreaId?: number }) => {
      let areaId = v.areaId || v.defaultAreaId;
      if (v.newArea) areaId = (await api<Area>('/floor/areas', { body: { name: v.newArea } })).id;
      return api<FloorTableRecord>('/floor/tables', { body: { code: v.code.trim().toUpperCase(), seats: v.seats, shape: v.shape, areaId } });
    },
    onSuccess: () => { invalidate(qc, qk.areas()); afterService(qc); },
  });
}

// ---------- Dashboard ----------
export const DASHBOARD_PIPELINE = ['waiting', 'cooking', 'ready', 'served'] as const;
const PIPELINE_LABEL: Record<string, string> = { waiting: 'Placed', cooking: 'Cooking', ready: 'Ready', served: 'Served' };

/** Everything the desktop dashboard derives from the server's figures */
export function dashboardView(d: Dashboard) {
  const k = d.kpis;
  const hasMoney = 'revenue' in k;
  const kpis: { label: string; value: string | number; money?: boolean }[] = [
    ...(hasMoney ? [{ label: 'Revenue today', value: k.revenue as number, money: true }] : []),
    { label: 'Orders', value: k.orders }, { label: 'Avg prep time', value: k.avgPrepMinutes + ' min' }, { label: 'Occupancy', value: `${k.occupied} / ${k.tables}` },
  ];
  const p = d.pipeline;
  const stages = DASHBOARD_PIPELINE.map((key) => ({ key, label: PIPELINE_LABEL[key], n: p[key] ?? 0 }));
  const pTotal = stages.reduce((n, x) => n + x.n, 0);
  const pServed: number = p.served ?? 0;
  const hourly: { h: number; revenue: number }[] = d.hourly ?? [];
  const maxH = Math.max(1, ...hourly.map((x) => x.revenue ?? 0));
  return { hasMoney, kpis, stages, pTotal, pServed, pPercent: pTotal ? Math.round((pServed / pTotal) * 100) : 0, hourly, maxH };
}

/** "Monday, 5 Dec" */
export const todayLabel = () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });

// ---------- Orders ----------
export const ORDER_TABS: ['all' | 'waiting' | 'cooking' | 'ready' | 'served' | 'cancelled', string][] = [['all', 'All'], ['waiting', 'Placed'], ['cooking', 'Cooking'], ['ready', 'Ready'], ['served', 'Served'], ['cancelled', 'Cancelled']];

/** Orders filtered by status tab and search text */
export function filterOrders(data: OrderItem[], tab: string, q: string): OrderItem[] {
  return data.filter((x) => (tab === 'all' || x.status === tab) && (!q || `${x.table} ${x.name} ${x.station}`.toLowerCase().includes(q.toLowerCase())));
}
export const inProgressCount = (data: OrderItem[]) => data.filter((x) => x.status === 'waiting' || x.status === 'cooking').length;
export const countByStatus = (data: OrderItem[], k: string) => (k === 'all' ? data.length : data.filter((x) => x.status === k).length);
export const hasMoneyColumn = (data: OrderItem[]) => !!data[0] && 'unitPrice' in data[0];
/** An order line's status can still be voided */
export const canVoidLine = (status: string) => status === 'waiting' || status === 'cooking';

// ---------- Tables ----------
export const tablesInArea = (tables: Table[], area: number | 'all') => tables.filter((t) => area === 'all' || t.areaId === area);
export const waitingForBill = (tables: Table[]) => tables.filter((t) => t.state === 'billing').length;
/** The dishes of one table grouped by guest number, guests in order (0 = shared) */
export function groupByGuest<I extends { guestNo: number }>(items: I[]): [number, I[]][] {
  const groups = new Map<number, I[]>();
  for (const it of items) groups.set(it.guestNo, [...(groups.get(it.guestNo) ?? []), it]);
  return [...groups.entries()].sort((a, b) => a[0] - b[0]);
}
/** Bill total after a discount given in rupees (never below 0). Result in paise. */
export const totalAfterDiscount = (totalPaise: number, discountRupees: number) => Math.max(0, totalPaise - discountRupees * 100);
export const noteOf = (i: { spice?: string | null; options?: string[]; note?: string }) => [i.spice, ...(i.options ?? []), i.note].filter(Boolean).join(' · ');

// ---------- Menu ----------
export const flattenMenu = (menu: MenuCategory[]): (Dish & { category: string })[] => menu.flatMap((c) => c.dishes.map((d) => ({ ...d, category: c.name })));
export const dishesInCategory = <D extends { categoryId: number }>(dishes: D[], cat: number | 'all'): D[] => dishes.filter((d) => cat === 'all' || d.categoryId === cat);
export const nameById = (list: { id: number; name: string }[] | undefined, id: number) => list?.find((x) => x.id === id)?.name ?? '';
export type DishForm = { name: string; description: string; categoryId: number; stationId: number; price: number; veg: boolean; prepMinutes: number; options: string; hasSpice: boolean };
export function dishFormFrom(dish: Partial<Dish>, cats: { id: number }[], stations: { id: number }[]): DishForm {
  return { name: dish.name ?? '', description: dish.description ?? '', categoryId: dish.categoryId ?? cats[0]?.id, stationId: dish.stationId ?? stations[0]?.id, price: dish.price != null ? dish.price / 100 : 0, veg: dish.veg ?? true, prepMinutes: dish.prepMinutes ?? 15, options: (dish.options ?? []).join(', '), hasSpice: dish.hasSpice ?? true };
}
/** The request body for saving a dish (price in paise; people who cannot see money never send a price) */
export function dishBody(f: DishForm, showsPrice: boolean) {
  const body = { ...f, options: f.options.split(',').map((x) => x.trim()).filter(Boolean), price: Math.round(f.price * 100) };
  if (showsPrice) return body;
  const { price: _price, ...withoutPrice } = body;
  return withoutPrice;
}

// ---------- Staff ----------
export const STAFF_TABS: [string, string][] = [['all', 'Everyone'], ['chef', 'Chefs'], ['waiter', 'Waiters'], ['manager', 'Managers']];
export const staffInTab = (staff: Staff[], tab: string) => staff.filter((p) => tab === 'all' || p.role === tab || (tab === 'manager' && ['owner', 'admin'].includes(p.role)));
export const onDutyCount = (staff: Staff[]) => staff.filter((p) => p.onDuty).length;
export const staffRoleLabel = (role: string) => role[0].toUpperCase() + role.slice(1);
export const dutyLabel = (p: Pick<Staff, 'onDuty' | 'onBreak'>) => (!p.onDuty ? 'Off duty' : p.onBreak ? 'On break' : 'On duty');
export type StaffForm = { name: string; phone: string; role: string; pin: string; email: string; password: string; stationId: number | undefined; areaId: number | undefined; maxParallel: number };
export const newStaffForm = (data: { stations: { id: number }[]; areas: { id: number }[] }): StaffForm => ({ name: '', phone: '', role: 'waiter', pin: '', email: '', password: '', stationId: data.stations[0]?.id, areaId: data.areas[0]?.id, maxParallel: 4 });
export const staffRoles = (canManagers: boolean) => ['waiter', 'chef', 'admin', ...(canManagers ? ['manager'] : [])];
export const isPinRole = (role: string) => role === 'waiter' || role === 'chef';
export function staffBody(f: StaffForm) {
  return { name: f.name, phone: f.phone, role: f.role, maxParallel: f.maxParallel, ...(isPinRole(f.role) ? { pin: f.pin } : { email: f.email, password: f.password }), stationId: f.role === 'chef' ? f.stationId : null, areaId: f.role === 'waiter' ? f.areaId : null };
}

// ---------- Shifts ----------
export const chefsOf = (staff: Staff[]) => staff.filter((p) => p.role === 'chef');
export const waitersOf = (staff: Staff[]) => staff.filter((p) => p.role === 'waiter');
export const alertRulesBody = (r: { areaSecs: number; managerSecs: number }) => ({ alertAreaSecs: r.areaSecs, alertManagerSecs: r.managerSecs });
/** The manager wait can never be shorter than the area wait + 15 s */
export const managerSecsAfterAreaChange = (v: number, areaSecs: number) => Math.max(v, areaSecs + 15);
export const waitingAtStation = (dash: Dashboard | undefined, id: number) => dash?.stations?.find((x) => x.id === id)?.waiting ?? 0;

// ---------- Billing ----------
/** Open tables, today's paid bills and the totals per payment method */
export function billingView(tables: Table[], bills: PaidBill[]) {
  const open = tables.filter((t) => t.state !== 'free');
  const today = bills.filter((b) => new Date(b.paidAt).toDateString() === new Date().toDateString());
  const sum = (m?: string) => today.filter((b) => !m || b.method === m).reduce((a, b) => a + b.total, 0);
  return { open, today, totals: { all: sum(), upi: sum('upi'), card: sum('card'), cash: sum('cash') } };
}

// ---------- Analytics ----------
export const maxRevenue = (days: { revenue: number }[]) => Math.max(1, ...days.map((d) => d.revenue));

// ---------- Settings ----------
export const restaurantBody = (f: Pick<RestaurantSettings, 'name' | 'address' | 'city' | 'taxPercent'>) => ({ name: f.name, address: f.address, city: f.city, taxPercent: f.taxPercent });
