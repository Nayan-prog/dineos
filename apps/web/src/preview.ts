// Live preview: the platform panel shows a restaurant's address in an iframe and posts the unsaved look to it.
// The message is { type: 'dineos-preview', theme, branding, landing }; it goes into the tenant query data, so the colours are applied
// and the screens re-picked for the new theme without a reload.
import { qk, type Core, type Tenant } from '@dineos/core';

const PLATFORM_HOST = ((import.meta.env.VITE_PLATFORM_HOST as string | undefined) ?? (import.meta.env.DEV ? 'platform-dineos.localhost' : 'platform-dineos.scaleagee.com')).toLowerCase();

export function installPreview(core: Core) {
  if (window.parent === window) return;                     // only inside an iframe
  window.addEventListener('message', (e: MessageEvent) => {
    let host = '';
    try { host = new URL(e.origin).hostname.toLowerCase(); } catch { return; }
    if (host !== PLATFORM_HOST) return;                     // only our own platform panel
    const d = e.data as { type?: string; theme?: Tenant['theme']; branding?: Tenant['branding']; landing?: Tenant['landing'] } | null;
    if (!d || d.type !== 'dineos-preview') return;
    core.queryClient.setQueryData<Tenant>(qk.tenant(), (t) => (t ? { ...t, ...(d.theme ? { theme: d.theme } : {}), branding: d.branding ?? t.branding, landing: d.landing ?? t.landing } : t));
  });
}
