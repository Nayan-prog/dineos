import { createElement, type ReactNode } from 'react';
import { createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router';
import { useTenant, type Core } from '@dineos/core';
import { Screen, type ScreenName } from './screens';
import { featureForPath } from './gates';
import { homeFor } from './ui';

/**
 * The URLs of a restaurant's address:
 *   /                restaurant website        /menu          public menu        /t/$qr  guest QR flow
 *   /admin/*         owner, manager, admin     /admin/login   their sign-in
 *   /staff           waiter / chef PIN sign-in /staff/w/*     waiter             /staff/c/*  chef
 * Old paths (/dashboard, /w/..., /c/..., /login ...) redirect to the new ones. Each route only says which screen to draw; the registry
 * (screens.ts) picks the file for this restaurant.
 */
const TEAM = ['owner', 'manager', 'admin'];
const MONEY = ['owner', 'manager'];
const FLOOR = ['owner', 'manager', 'admin', 'waiter'];
const WAITER = ['waiter'];
const CHEF = ['chef'];

/** A page behind a plan feature: shows "Not available on your plan" when the feature is off */
function Gated({ path, children }: { path: string; children: ReactNode }) {
  const tenant = useTenant();
  const feature = featureForPath(path);
  if (feature && tenant.data?.features[feature] === false) return <Screen name="NotAvailable" />;
  return <>{children}</>;
}

const draw = (name: ScreenName) => createElement(Screen as unknown as (p: { name: ScreenName }) => ReactNode, { name });

export function createAppRouter(core: Core) {
  const root = createRootRoute({ component: () => <Outlet />, notFoundComponent: () => <Screen name="NotFound" /> });

  /** must be signed in with one of these roles, otherwise go to the sign-in page (or to the person's own home) */
  const guard = (roles: string[], loginTo: '/admin/login' | '/staff') => () => {
    const s = core.session.get();
    if (!s) throw redirect({ to: loginTo });
    if (!roles.includes(s.staff.role)) throw redirect({ to: homeFor(s.staff.role) as never });
  };

  const open = <P extends string>(path: P, name: ScreenName, extra: object = {}) =>
    createRoute({ getParentRoute: () => root, path, component: () => <Gated path={path}>{draw(name)}</Gated>, ...extra });
  const framed = <P extends string>(layout: 'AdminLayout' | 'StaffLayout', path: P, name: ScreenName, roles: string[], extra: object = {}) =>
    createRoute({
      getParentRoute: () => root, path, beforeLoad: guard(roles, layout === 'AdminLayout' ? '/admin/login' : '/staff'),
      component: () => <Screen name={layout}><Gated path={path}>{draw(name)}</Gated></Screen>, ...extra,
    });
  const admin = <P extends string>(path: P, name: ScreenName, roles = TEAM, extra: object = {}) => framed('AdminLayout', path, name, roles, extra);
  const staff = <P extends string>(path: P, name: ScreenName, roles: string[], extra: object = {}) => framed('StaffLayout', path, name, roles, extra);
  /** an old path: sends the visitor (params and search kept) to its new address */
  const moved = <P extends string>(from: P, to: string) =>
    createRoute({ getParentRoute: () => root, path: from, beforeLoad: ({ params, location }) => { throw redirect({ to: to as never, params: params as never, search: (location.search ?? {}) as never }); } });

  const routes = [
    // ---- public ----
    open('/', 'Landing'),
    open('/menu', 'PublicMenu'),
    open('/t/$qr', 'GuestFlow'),
    // ---- sign-in ----
    createRoute({
      getParentRoute: () => root, path: '/admin/login',
      beforeLoad: () => { const s = core.session.get(); if (s && TEAM.includes(s.staff.role)) throw redirect({ to: '/admin/dashboard' }); },
      component: () => draw('AdminLogin'),
    }),
    createRoute({
      getParentRoute: () => root, path: '/staff',
      // a signed-in person goes to their own home; everyone else sees the PIN sign-in
      beforeLoad: () => { const s = core.session.get(); if (s) throw redirect({ to: s.staff.role === 'waiter' ? '/staff/w' : s.staff.role === 'chef' ? '/staff/c' : '/admin/staff' }); },
      component: () => draw('StaffLogin'),
    }),
    createRoute({ getParentRoute: () => root, path: '/admin', beforeLoad: () => { throw redirect({ to: core.session.get() ? '/admin/dashboard' : '/admin/login' }); } }),

    // ---- owner · manager · admin (admin never receives money fields from the API) ----
    admin('/admin/dashboard', 'AdminDashboard'),
    admin('/admin/orders', 'Orders'),
    admin('/admin/kitchen', 'Kitchen', TEAM, { validateSearch: (s: Record<string, unknown>): { station?: number } => (Number(s.station) > 0 ? { station: Number(s.station) } : {}) }),
    admin('/admin/stations', 'StationQueues'),
    admin('/admin/tables', 'Tables'),
    admin('/admin/tables/new', 'AddTable'),
    admin('/admin/tables/added/$id', 'TableAdded'),
    admin('/admin/tables/$id', 'TableDetail'),
    admin('/admin/notifications', 'Notifications'),
    admin('/admin/profile', 'Profile'),
    admin('/admin/menu', 'MenuAdmin'),
    admin('/admin/staff', 'Staff'),
    admin('/admin/shifts', 'Shifts'),
    admin('/admin/billing', 'Billing', MONEY),
    admin('/admin/analytics', 'Analytics', MONEY),
    admin('/admin/settings', 'Settings'),

    // ---- waiter ----
    staff('/staff/w', 'WaiterHome', WAITER),
    staff('/staff/w/tables', 'WaiterTables', WAITER),
    staff('/staff/w/table/$id', 'WaiterTableDetail', WAITER),
    staff('/staff/w/take-order', 'WaiterTakeOrder', FLOOR),
    staff('/staff/w/alerts', 'WaiterAlerts', WAITER),
    staff('/staff/w/orders', 'WaiterOrders', WAITER),
    staff('/staff/w/bill/$table', 'WaiterBill', WAITER),
    staff('/staff/w/profile', 'WaiterProfile', WAITER),
    staff('/staff/w/notifications', 'WaiterNotifications', WAITER),
    // ---- chef ----
    staff('/staff/c', 'ChefQueue', CHEF),
    staff('/staff/c/done', 'ChefDone', CHEF),
    staff('/staff/c/stock', 'ChefStock', CHEF),
    staff('/staff/c/station', 'ChefStation', CHEF),
    staff('/staff/c/ticket/$table', 'ChefTicket', CHEF),
    staff('/staff/c/profile', 'ChefProfile', CHEF),
    staff('/staff/c/notifications', 'ChefNotifications', CHEF),

    // ---- old paths -> new paths (/menu and /staff changed meaning: see the routes above) ----
    moved('/login', '/admin/login'),
    moved('/dashboard', '/admin/dashboard'), moved('/orders', '/admin/orders'), moved('/kitchen', '/admin/kitchen'), moved('/stations', '/admin/stations'),
    moved('/tables', '/admin/tables'), moved('/tables/new', '/admin/tables/new'), moved('/tables/added/$id', '/admin/tables/added/$id'), moved('/tables/$id', '/admin/tables/$id'),
    moved('/billing', '/admin/billing'), moved('/analytics', '/admin/analytics'), moved('/settings', '/admin/settings'), moved('/shifts', '/admin/shifts'),
    moved('/notifications', '/admin/notifications'), moved('/profile', '/admin/profile'),
    moved('/w', '/staff/w'), moved('/w/tables', '/staff/w/tables'), moved('/w/table/$id', '/staff/w/table/$id'), moved('/w/take-order', '/staff/w/take-order'), moved('/w/alerts', '/staff/w/alerts'),
    moved('/w/orders', '/staff/w/orders'), moved('/w/bill/$table', '/staff/w/bill/$table'), moved('/w/profile', '/staff/w/profile'), moved('/w/notifications', '/staff/w/notifications'),
    moved('/c', '/staff/c'), moved('/c/done', '/staff/c/done'), moved('/c/stock', '/staff/c/stock'), moved('/c/station', '/staff/c/station'), moved('/c/ticket/$table', '/staff/c/ticket/$table'),
    moved('/c/profile', '/staff/c/profile'), moved('/c/notifications', '/staff/c/notifications'),
  ] as const;

  return createRouter({ routeTree: root.addChildren([...routes]), defaultPreload: 'intent' });
}

declare module '@tanstack/react-router' { interface Register { router: ReturnType<typeof createAppRouter> } }
