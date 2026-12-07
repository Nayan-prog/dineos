import { createContext, createElement, lazy, Suspense, useContext, useRef, type ComponentType, type ReactNode } from 'react';
import { ScreenSkeleton } from './ui';
import type { GuestSession, GuestTable, GuestVerifyResult, Theme } from '@dineos/shared';

/**
 * The screen registry. Every screen of the restaurant app has a name; pickScreen(name, tenant) finds the file that draws it:
 *
 *   1. ui/tenants/<slug>/<Name>.tsx    a screen made only for this restaurant
 *   2. ui/themes/<theme>/<Name>.tsx    the restaurant's theme (modern, classic, ...)
 *   3. ui/base/<Name>.tsx              the default (always exists)
 *
 * Only the chosen file is downloaded (lazy loaders). A screen file default-exports a component with the props listed in ScreenProps.
 * Screens call @dineos/core hooks themselves, so most take no props; layouts take children; the guest steps take what the guest flow hands them.
 */

type None = unknown; // no props: the screen reads what it needs through @dineos/core hooks

/** One dish line in the guest's cart */
export type GuestCartLine = { key: number; dishId: number; name: string; price: number; qty: number; guestNo: number; spice: string | null; options: string[]; note: string };
type GuestHead = ReactNode;

export interface ScreenProps {
  // public
  Landing: None;
  PublicMenu: None;
  Paused: None;
  NotAvailable: None;
  NotFound: None;
  // guest QR flow (GuestFlow owns the state machine and renders the steps below)
  GuestFlow: None;
  GuestLayout: { children: ReactNode; centered?: boolean };
  GuestSignIn: { qr: string; restaurant: GuestTable['restaurant']; table: GuestTable['table']; step: 'signin' | 'verify'; phone: string; devCode?: string; onSent: (phone: string, devCode?: string) => void; onVerified: (r: GuestVerifyResult) => void; onBack: () => void };
  GuestName: { onDone: (name: string) => void | Promise<void> };
  GuestGuests: { head: GuestHead; guests: number; onPick: (n: number) => void; onContinue: () => void | Promise<void> };
  GuestMenu: { head: GuestHead; menu: GuestTable['menu']; guestCount: number; cart: GuestCartLine[]; setCart: (cart: GuestCartLine[]) => void; onNext: () => void };
  GuestReview: { head: GuestHead; cart: GuestCartLine[]; setCart: (cart: GuestCartLine[]) => void; total: number; onPlace: () => Promise<void> };
  GuestTrack: { head: GuestHead; s: GuestSession; token: string; onMore: () => void; onBill: () => void };
  GuestBill: { head: GuestHead; s: GuestSession; onAsk: (method: string) => void | Promise<void> };
  GuestThanks: { restaurantName: string; guestName?: string; total: number; onDone: () => void };
  // owner, manager, admin
  AdminLayout: { children: ReactNode };
  AdminLogin: None;
  AdminDashboard: None;
  Orders: None;
  Kitchen: None;
  StationQueues: None;
  Tables: None;
  TableDetail: None;
  AddTable: None;
  TableAdded: None;
  MenuAdmin: None;
  Staff: None;
  Shifts: None;
  Billing: None;
  Analytics: None;
  Settings: None;
  Notifications: None;
  Profile: None;
  // waiter and chef
  StaffLayout: { children: ReactNode };
  StaffLogin: None;
  WaiterHome: None;
  WaiterTables: None;
  WaiterTableDetail: None;
  WaiterTakeOrder: None;
  WaiterAlerts: None;
  WaiterOrders: None;
  WaiterBill: None;
  WaiterProfile: None;
  WaiterNotifications: None;
  ChefQueue: None;
  ChefDone: None;
  ChefStock: None;
  ChefStation: None;
  ChefTicket: None;
  ChefProfile: None;
  ChefNotifications: None;
}
export type ScreenName = keyof ScreenProps;

/** What pickScreen needs to know about the restaurant */
export type ScreenTenant = { slug: string; theme: Theme };
const FALLBACK: ScreenTenant = { slug: '', theme: 'base' };

type Loader = () => Promise<{ default: ComponentType<any> }>;
// lazy loaders only: nothing is downloaded until a screen is picked. ui/base/_impl holds the base implementations and is not a screen.
const files = import.meta.glob<{ default: ComponentType<never> }>(['./ui/base/*.tsx', './ui/themes/*/*.tsx', './ui/tenants/*/*.tsx']) as Record<string, Loader>;

const cache = new Map<string, ComponentType<never>>();
/** screens whose file has already arrived: they are drawn at once, without going through Suspense */
const loaded = new Map<string, ComponentType<any>>();

/** The path of the file that draws `name` for this restaurant (tenant override, then theme, then base) */
export function screenFile(name: ScreenName, tenant: ScreenTenant): string {
  const candidates = [`./ui/tenants/${tenant.slug}/${name}.tsx`, `./ui/themes/${tenant.theme}/${name}.tsx`, `./ui/base/${name}.tsx`];
  const hit = candidates.find((p) => p in files);
  if (!hit) throw new Error(`No screen file for ${name}`);
  return hit;
}

/** The component for a screen. The same restaurant + theme + name always gives the same component (stable identity for React). */
export function pickScreen<N extends ScreenName>(name: N, tenant: ScreenTenant): ComponentType<ScreenProps[N]> {
  const key = `${tenant.slug}|${tenant.theme}|${name}`;
  let c = cache.get(key);
  if (!c) {
    const load = files[screenFile(name, tenant)];
    const L = lazy(async () => { const m = await load(); loaded.set(key, m.default); return m; });
    // decided once per mounted screen: a screen that was preloaded is drawn directly (no fallback flash); one that was not suspends as usual
    const Picked = (props: Record<string, unknown>) => { const ready = useRef(loaded.get(key)); return createElement((ready.current ?? L) as ComponentType<Record<string, unknown>>, props); };
    c = Picked as unknown as ComponentType<never>; cache.set(key, c);
  }
  return c as unknown as ComponentType<ScreenProps[N]>;
}

/** Starts downloading the files of these screens (for this restaurant) and resolves when they are all here */
export function preloadScreens(names: ScreenName[], tenant: ScreenTenant): Promise<unknown> {
  return Promise.all(names.map((name) => {
    const key = `${tenant.slug}|${tenant.theme}|${name}`;
    if (loaded.has(key)) return Promise.resolve();
    return files[screenFile(name, tenant)]().then((m) => { loaded.set(key, m.default); }, () => undefined);
  }));
}

const ADMIN_PAGES: Record<string, ScreenName> = {
  dashboard: 'AdminDashboard', orders: 'Orders', kitchen: 'Kitchen', stations: 'StationQueues', tables: 'Tables', notifications: 'Notifications', profile: 'Profile',
  menu: 'MenuAdmin', staff: 'Staff', shifts: 'Shifts', billing: 'Billing', analytics: 'Analytics', settings: 'Settings',
};
const WAITER_PAGES: Record<string, ScreenName> = {
  '': 'WaiterHome', tables: 'WaiterTables', table: 'WaiterTableDetail', 'take-order': 'WaiterTakeOrder', alerts: 'WaiterAlerts', orders: 'WaiterOrders',
  bill: 'WaiterBill', profile: 'WaiterProfile', notifications: 'WaiterNotifications',
};
const CHEF_PAGES: Record<string, ScreenName> = {
  '': 'ChefQueue', done: 'ChefDone', stock: 'ChefStock', station: 'ChefStation', ticket: 'ChefTicket', profile: 'ChefProfile', notifications: 'ChefNotifications',
};
/** The screens the page at this path needs first: its frame and the page itself (what the route group draws) */
export function screensForPath(pathname: string): ScreenName[] {
  const p = pathname.replace(/\/+$/, '') || '/';
  const [, a, b, c] = p.split('/');
  if (p === '/') return ['Landing'];
  if (p === '/menu') return ['PublicMenu'];
  if (a === 't') return ['GuestLayout', 'GuestFlow', 'GuestSignIn', 'GuestName', 'GuestGuests', 'GuestMenu', 'GuestReview', 'GuestTrack', 'GuestBill', 'GuestThanks'];
  if (a === 'admin') return b === 'login' ? ['AdminLogin'] : b === 'tables' ? ['AdminLayout', c === 'new' ? 'AddTable' : c === 'added' ? 'TableAdded' : c ? 'TableDetail' : 'Tables'] : ['AdminLayout', ...(ADMIN_PAGES[b ?? ''] ? [ADMIN_PAGES[b ?? '']] : [])];
  if (a === 'staff' && !b) return ['StaffLogin'];
  if (a === 'staff' && b === 'w') return ['StaffLayout', WAITER_PAGES[c ?? ''] ?? 'WaiterHome'];
  if (a === 'staff' && b === 'c') return ['StaffLayout', CHEF_PAGES[c ?? ''] ?? 'ChefQueue'];
  return [];
}

// ---------- which restaurant we are drawing for ----------
const TenantCtx = createContext<ScreenTenant>(FALLBACK);
export const TenantProvider = TenantCtx.Provider;

/** The component for a screen, for the current restaurant */
export function useScreen<N extends ScreenName>(name: N): ComponentType<ScreenProps[N]> {
  return pickScreen(name, useContext(TenantCtx));
}

/** <Screen name="Orders" />, <Screen name="AdminLayout">...</Screen>, <Screen name="GuestName" onDone={...} /> */
export function Screen<N extends ScreenName>(props: { name: N } & ScreenProps[N]) {
  const { name, ...rest } = props as { name: N } & Record<string, unknown>;
  const C = useScreen(name) as unknown as ComponentType<Record<string, unknown>>;
  return createElement(Suspense, { fallback: createElement(ScreenSkeleton) }, createElement(C, rest));
}
