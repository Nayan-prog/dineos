import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import './index.css';
import { queryClient } from './api';
import { Shell } from './ui';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Requests from './pages/Requests';
import RequestDetail from './pages/RequestDetail';
import Restaurants from './pages/Restaurants';
import RestaurantDetail from './pages/RestaurantDetail';
import Audit from './pages/Audit';
import { REQUEST_STATUSES, type RequestStatus } from '@dineos/shared';

const root = createRootRoute({ component: () => <Outlet /> });
const login = createRoute({ getParentRoute: () => root, path: '/login', component: Login });
const shell = createRoute({ getParentRoute: () => root, id: 'shell', component: Shell });
const child = (path: string, component: () => React.ReactNode) => createRoute({ getParentRoute: () => shell, path, component });

const routeTree = root.addChildren([
  login,
  shell.addChildren([
    child('/', Overview),
    createRoute({
      getParentRoute: () => shell, path: '/requests', component: Requests,
      validateSearch: (s: Record<string, unknown>): { status?: RequestStatus } => ((REQUEST_STATUSES as readonly string[]).includes(String(s.status)) ? { status: s.status as RequestStatus } : {}),
    }),
    child('/requests/$id', RequestDetail),
    child('/restaurants', Restaurants),
    child('/restaurants/$id', RestaurantDetail),
    child('/audit', Audit),
  ]),
]);

const router = createRouter({ routeTree, defaultPreload: 'intent' });
declare module '@tanstack/react-router' { interface Register { router: typeof router } }

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></StrictMode>);
