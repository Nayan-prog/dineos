import { StrictMode, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError, createCore, CoreProvider, qk, useTenant, type Tenant } from '@dineos/core';
import { RouterProvider } from '@tanstack/react-router';
import { coreOptions } from './adapters';
import { applyBranding } from './branding';
import { pausedStore } from './paused';
import { installPreview } from './preview';
import { createAppRouter } from './routes';
import { preloadScreens, Screen, screensForPath, TenantProvider, type ScreenTenant } from './screens';
import { ToastProvider } from './ui';

// the core is created once, here: the API client, saved sign-in and query cache for the whole app
const core = createCore(coreOptions);
const router = createAppRouter(core);

type Boot = { tenant: Tenant | null; failed: boolean };

/** Ask the API which restaurant this address is before the first screen is drawn, so every screen (and the screen registry) knows it at once */
async function boot(): Promise<Boot> {
  try {
    const tenant = await core.queryClient.fetchQuery({ queryKey: qk.tenant(), queryFn: () => core.api<Tenant>('/tenant'), staleTime: 60_000 });
    document.title = tenant.name;
    await applyBranding(tenant.branding);          // colours and font are in place before the first paint
    // the screen files for this page (its frame and the page itself) are fetched now, so the first paint has no blank flash; never wait longer than 2 s
    await Promise.race([preloadScreens(screensForPath(location.pathname), { slug: tenant.slug, theme: tenant.theme }), new Promise((r) => setTimeout(r, 2000))]);
    return { tenant, failed: false };
  } catch (e) {
    // PAUSED sets the paused store through the core's onPaused; any other failure (404: no such restaurant) shows NotFound
    await applyBranding(undefined);                // paused / not found pages use the default look
    if (!(e instanceof ApiError && e.code === 'PAUSED')) return { tenant: null, failed: true };
    return { tenant: null, failed: false };
  }
}

/**
 * Follows the restaurant's data (it can change while the app is open: the platform panel's live preview, or an owner saving the website):
 * hands the screen registry the current slug + theme, and re-applies the design tokens when they change.
 */
function TenantBridge({ boot, children }: { boot: Boot; children: ReactNode }) {
  const live = useTenant().data ?? boot.tenant;
  const slug = live?.slug ?? '', theme = live?.theme ?? 'base';
  const screenTenant = useMemo<ScreenTenant>(() => ({ slug, theme }), [slug, theme]);
  const tokens = JSON.stringify(live?.branding ?? {});
  useEffect(() => { void applyBranding(JSON.parse(tokens)); }, [tokens]);
  return <TenantProvider value={screenTenant}>{children}</TenantProvider>;
}

function Root({ tenant, failed }: Boot) {
  const paused = useSyncExternalStore(pausedStore.subscribe, pausedStore.get, pausedStore.get);
  if (paused) return <Screen name="Paused" />;
  if (failed || !tenant) return <Screen name="NotFound" />;
  return <RouterProvider router={router} />;
}

boot().then((b) => {
  installPreview(core);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <CoreProvider core={core}>
        <TenantBridge boot={b}>
          <ToastProvider><Root {...b} /></ToastProvider>
        </TenantBridge>
      </CoreProvider>
    </StrictMode>,
  );
});
