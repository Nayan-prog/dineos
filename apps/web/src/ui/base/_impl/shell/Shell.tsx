import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { isManagerTeam } from '@dineos/shared';
import { useChef, useLive, useLogout, useNotifications, useSession, useTenant, useWaiterTables, type Me } from '@dineos/core';
import { homeFor, Icon, loginFor, MeCtx, Modal, useIsMobile, useToast } from '../../../../ui';
import { featureForPath } from '../../../../gates';

/** Is the plan feature behind this route switched on for the restaurant? (true until the tenant is known) */
export function useGate() {
  const t = useTenant();
  return (to?: string) => { const f = to ? featureForPath(to) : null; return !f || t.data?.features[f] !== false; };
}
/** The nav list without the entries whose feature is off (and without section titles that end up empty) */
export function visibleNav(items: NavItem[], on: (to?: string) => boolean): NavItem[] {
  const kept = items.filter((it) => it.length === 1 || on(it[2]));
  return kept.filter((it, i) => it.length > 1 || (kept[i + 1] && kept[i + 1].length > 1));
}

// ---------- navigation per role ----------
export type NavItem = [icon: string, label: string, to: string] | [section: string];
export const NAV: Record<string, NavItem[]> = {
  manager: [['Overview'], ['dash', 'Dashboard', '/admin/dashboard'], ['Service'], ['orders', 'Orders', '/admin/orders'], ['kitchen', 'Kitchen Display', '/admin/kitchen'], ['orders', 'Station queues', '/admin/stations'], ['tables', 'Tables', '/admin/tables'], ['billing', 'Billing', '/admin/billing'],
    ['Manage'], ['menu', 'Menu & Dishes', '/admin/menu'], ['staff', 'Staff & Chefs', '/admin/staff'], ['shifts', 'Shifts & Sections', '/admin/shifts'], ['analytics', 'Analytics', '/admin/analytics'], ['settings', 'Settings', '/admin/settings']],
  admin: [['Overview'], ['dash', 'Dashboard', '/admin/dashboard'], ['Service'], ['orders', 'Orders', '/admin/orders'], ['kitchen', 'Kitchen Display', '/admin/kitchen'], ['orders', 'Station queues', '/admin/stations'], ['tables', 'Tables', '/admin/tables'],
    ['Manage'], ['menu', 'Menu & Dishes', '/admin/menu'], ['staff', 'Staff & Chefs', '/admin/staff'], ['shifts', 'Shifts & Sections', '/admin/shifts'], ['settings', 'Settings', '/admin/settings']],
  waiter: [['Overview'], ['home', 'Home', '/staff/w'], ['Service'], ['tables', 'My tables', '/staff/w/tables'], ['pen', 'Take order', '/staff/w/take-order'], ['Account'], ['bell', 'Alerts', '/staff/w/alerts']],
  chef: [['Kitchen'], ['orders', 'Station queue', '/staff/c'], ['check', 'Done today', '/staff/c/done'], ['box', 'Stock', '/staff/c/stock']],
};
export const ROLE_LABEL: Record<string, string> = { owner: 'Owner', manager: 'Manager', admin: 'Admin', waiter: 'Waiter', chef: 'Chef' };


// ---------- phone shell (same structure as apps/mobile) ----------
type Tab = { label: string; icon: string; to?: string; profile?: boolean; cta?: boolean };
const PROFILE: Tab = { label: 'Profile', icon: 'user', profile: true };
/** Bottom nav per role, same tabs and order as the app. A tab with no `to` has no web page yet. */
const TABS: Record<string, Tab[]> = {
  manager: [{ label: 'Dashboard', icon: 'dash', to: '/admin/dashboard' }, { label: 'Tables', icon: 'tables', to: '/admin/tables' }, { label: 'Team', icon: 'staff', to: '/admin/staff' }, { label: 'Alerts', icon: 'bell', to: '/admin/notifications' }, { label: 'Profile', icon: 'user', to: '/admin/profile' }],
  waiter: [{ label: 'Home', icon: 'home', to: '/staff/w' }, { label: 'My tables', icon: 'tables', to: '/staff/w/tables' }, { label: 'Order', icon: 'plus', to: '/staff/w/take-order', cta: true }, { label: 'Orders', icon: 'orders', to: '/staff/w/orders' }, { label: 'Profile', icon: 'user', to: '/staff/w/profile' }],
  chef: [{ label: 'Queue', icon: 'kitchen', to: '/staff/c' }, { label: 'Done', icon: 'check', to: '/staff/c/done' }, { label: 'Stock', icon: 'box', to: '/staff/c/stock' }, { label: 'Alerts', icon: 'bell', to: '/staff/c/notifications' }, { label: 'Profile', icon: 'user', to: '/staff/c/profile' }],
};
const tabOn = (t: Tab, path: string) => !!t.to && (path === t.to || (t.to === '/staff/c' && (path.startsWith('/staff/c/station') || path.startsWith('/staff/c/ticket'))) || (t.to === '/staff/w/tables' ? path.startsWith('/staff/w/table') : t.to !== '/staff/w' && t.to !== '/staff/c' && path.startsWith(t.to + '/')));

const C_TABS = ['/staff/c', '/staff/c/done', '/staff/c/stock', '/staff/c/profile'];
const C_NO_NAV = ['/staff/c/ticket'];

// waiter pages: tab pages get the header + nav, detail pages draw their own heading; pages with a sticky action bar hide the nav
const W_TABS = ['/staff/w', '/staff/w/tables', '/staff/w/orders', '/staff/w/profile'];
const W_NO_NAV = ['/staff/w/take-order', '/staff/w/bill', '/staff/w/table', '/staff/w/alerts'];

function MobileShell({ me, online, path, logout, children }: { me: Me; online: boolean; path: string; logout: () => void; children: ReactNode }) {
  const nav = useNavigate();
  const toast = useToast();
  const [drawer, setDrawer] = useState(false);
  const [profile, setProfile] = useState(false);
  useEffect(() => { setDrawer(false); setProfile(false); }, [path]);
  const floor = me.role === 'waiter' || me.role === 'chef';
  const { unread } = useNotifications(!floor);
  const waiter = me.role === 'waiter';
  const w = useWaiterTables(waiter);
  const chef = me.role === 'chef';
  const c = useChef(chef);
  const duty = waiter ? w : c;
  const bare = waiter ? !W_TABS.includes(path) : chef ? !C_TABS.includes(path) : !floor && path !== '/admin/dashboard'; // detail pages have no top bar: the page draws its own heading
  const noNav = (waiter && W_NO_NAV.some((x) => path === x || path.startsWith(x + '/'))) || (chef && C_NO_NAV.some((x) => path === x || path.startsWith(x + '/')));
  const on = useGate();
  const items = visibleNav(NAV[me.role === 'owner' ? 'manager' : me.role], on);
  const here = items.find((it) => it.length > 1 && (path === it[2] || path.startsWith(it[2] + '/'))) as [string, string, string] | undefined;
  const label = here?.[1] ?? (path.startsWith('/staff/w/table') ? 'Table' : 'Home');
  const home = path === homeFor(me.role);
  const tabs = TABS[floor ? me.role : 'manager'].filter((t) => on(t.to));
  const sub = floor ? (me.role === 'waiter' ? 'Waiter' : 'Chef') + ' · ' + label : ROLE_LABEL[me.role] + ' · Spice Garden';
  const goTab = (t: Tab) => { if (t.profile && !t.to) setProfile(true); else if (t.to) nav({ to: t.to }); else toast(`${t.label} on phones is coming soon`); };
  return (
    <div className={(noNav) ? "min-h-dvh flex flex-col [&_.mchip.lg]:min-h-11 [&_.chips_button]:relative [&_.wfor_button]:relative [&_.wstep_button]:relative [&_.stepper_button]:relative [&_.mstep_button]:relative [&_.chips_button::after]:content-[''] [&_.chips_button::after]:absolute [&_.chips_button::after]:left-1/2 [&_.chips_button::after]:top-1/2 [&_.chips_button::after]:w-[max(100%,_44px)] [&_.chips_button::after]:h-[max(100%,_44px)] [&_.chips_button::after]:[transform:translate(-50%,_-50%)] [&_.wfor_button::after]:content-[''] [&_.wfor_button::after]:absolute [&_.wfor_button::after]:left-1/2 [&_.wfor_button::after]:top-1/2 [&_.wfor_button::after]:w-[max(100%,_44px)] [&_.wfor_button::after]:h-[max(100%,_44px)] [&_.wfor_button::after]:[transform:translate(-50%,_-50%)] [&_.wstep_button::after]:content-[''] [&_.wstep_button::after]:absolute [&_.wstep_button::after]:left-1/2 [&_.wstep_button::after]:top-1/2 [&_.wstep_button::after]:w-[max(100%,_44px)] [&_.wstep_button::after]:h-[max(100%,_44px)] [&_.wstep_button::after]:[transform:translate(-50%,_-50%)] [&_.stepper_button::after]:content-[''] [&_.stepper_button::after]:absolute [&_.stepper_button::after]:left-1/2 [&_.stepper_button::after]:top-1/2 [&_.stepper_button::after]:w-[max(100%,_44px)] [&_.stepper_button::after]:h-[max(100%,_44px)] [&_.stepper_button::after]:[transform:translate(-50%,_-50%)] [&_.mstep_button::after]:content-[''] [&_.mstep_button::after]:absolute [&_.mstep_button::after]:left-1/2 [&_.mstep_button::after]:top-1/2 [&_.mstep_button::after]:w-[max(100%,_44px)] [&_.mstep_button::after]:h-[max(100%,_44px)] [&_.mstep_button::after]:[transform:translate(-50%,_-50%)] [&_.tabs_button]:min-w-11 [&_.wsearch_input]:h-11 m-app nonav" : "min-h-dvh flex flex-col [&_.mchip.lg]:min-h-11 [&_.chips_button]:relative [&_.wfor_button]:relative [&_.wstep_button]:relative [&_.stepper_button]:relative [&_.mstep_button]:relative [&_.chips_button::after]:content-[''] [&_.chips_button::after]:absolute [&_.chips_button::after]:left-1/2 [&_.chips_button::after]:top-1/2 [&_.chips_button::after]:w-[max(100%,_44px)] [&_.chips_button::after]:h-[max(100%,_44px)] [&_.chips_button::after]:[transform:translate(-50%,_-50%)] [&_.wfor_button::after]:content-[''] [&_.wfor_button::after]:absolute [&_.wfor_button::after]:left-1/2 [&_.wfor_button::after]:top-1/2 [&_.wfor_button::after]:w-[max(100%,_44px)] [&_.wfor_button::after]:h-[max(100%,_44px)] [&_.wfor_button::after]:[transform:translate(-50%,_-50%)] [&_.wstep_button::after]:content-[''] [&_.wstep_button::after]:absolute [&_.wstep_button::after]:left-1/2 [&_.wstep_button::after]:top-1/2 [&_.wstep_button::after]:w-[max(100%,_44px)] [&_.wstep_button::after]:h-[max(100%,_44px)] [&_.wstep_button::after]:[transform:translate(-50%,_-50%)] [&_.stepper_button::after]:content-[''] [&_.stepper_button::after]:absolute [&_.stepper_button::after]:left-1/2 [&_.stepper_button::after]:top-1/2 [&_.stepper_button::after]:w-[max(100%,_44px)] [&_.stepper_button::after]:h-[max(100%,_44px)] [&_.stepper_button::after]:[transform:translate(-50%,_-50%)] [&_.mstep_button::after]:content-[''] [&_.mstep_button::after]:absolute [&_.mstep_button::after]:left-1/2 [&_.mstep_button::after]:top-1/2 [&_.mstep_button::after]:w-[max(100%,_44px)] [&_.mstep_button::after]:h-[max(100%,_44px)] [&_.mstep_button::after]:[transform:translate(-50%,_-50%)] [&_.tabs_button]:min-w-11 [&_.wsearch_input]:h-11 m-app"}>
      {!bare && (
        <header className="sticky top-0 z-20 flex-none h-[calc(56px_+_env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] pr-3 pb-0 pl-1 flex items-center gap-2 bg-bg print:hidden!">
          {floor
            ? <button className="w-11 h-11 flex-none flex items-center justify-center border-0 p-0 bg-transparent rounded-[22px] text-fg [transition:transform_var(--t-fast)_var(--ease)] active:[transform:scale(.94)]" aria-label="Profile" onClick={() => nav({ to: waiter ? '/staff/w/profile' : '/staff/c/profile' })}><span className="w-9 h-9 rounded-[18px] bg-chip2 flex items-center justify-center font-semibold flex-none">{me.name[0]}</span></button>
            : <button className="w-11 h-11 flex-none flex items-center justify-center border-0 p-0 bg-transparent rounded-[22px] text-fg [transition:transform_var(--t-fast)_var(--ease)] active:[transform:scale(.94)]" aria-label="Open menu" onClick={() => setDrawer(true)}><Icon name="hamburger" size={22} /></button>}
          {floor
            ? <div className="flex-1 min-w-0"><div className="whitespace-nowrap overflow-hidden text-ellipsis text-[16px] font-bold">{me.name}</div><div className="text-muted text-[12.5px] whitespace-nowrap overflow-hidden text-ellipsis">{waiter ? w.sub : chef ? c.sub : sub}</div></div>
            : <span className="font-brand font-bold flex-1 text-center text-[20px] in-[.top]:text-[22px]">DineOS</span>}
          {floor
            ? <button className="h-8.5 py-0 px-3 flex items-center gap-1.5 border-0 bg-transparent text-[12.5px] font-semibold in-[.m-app]:min-h-11" onClick={duty.toggleBreak} style={{ color: duty.onBreak ? '#f5c27a' : '#7fcfa3' }}><span className="w-2 h-2 rounded-[4px] inline-block flex-none [transition:background-color_var(--t-base)_var(--ease)]" style={{ background: duty.onBreak ? 'var(--color-amber)' : 'var(--color-green)' }} />{duty.onBreak ? 'On break' : 'On duty'}</button>
            : <span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted" aria-label={online ? 'Live' : 'Connecting'}><span className="w-2 h-2 rounded-[4px] inline-block flex-none [transition:background-color_var(--t-base)_var(--ease)]" style={{ background: online ? 'var(--color-green)' : 'var(--color-amber)' }} /></span>}
          {!floor && on('/admin/notifications') && <button className="w-11 h-11 flex-none flex items-center justify-center border-0 p-0 bg-transparent rounded-[22px] text-fg [transition:transform_var(--t-fast)_var(--ease)] active:[transform:scale(.94)] relative!" aria-label="Notifications" onClick={() => nav({ to: '/admin/notifications' })}><Icon name="bell" size={22} />{unread > 0 && <span className="absolute top-2.5 right-2.75 w-2 h-2 rounded-[4px] bg-brand" />}</button>}
        </header>
      )}
      <main key={path} className={(bare) ? "flex-1 min-w-0 px-4 pb-[calc(96px_+_env(safe-area-inset-bottom))] flex flex-col gap-5.5 [animation:page-in_220ms_var(--ease)_backwards] pt-[calc(12px_+_env(safe-area-inset-top))] in-[.m-app.nonav]:pb-[calc(24px_+_env(safe-area-inset-bottom))]" : "flex-1 min-w-0 pt-3 px-4 pb-[calc(96px_+_env(safe-area-inset-bottom))] flex flex-col gap-5.5 [animation:page-in_220ms_var(--ease)_backwards] in-[.m-app.nonav]:pb-[calc(24px_+_env(safe-area-inset-bottom))]"}>
        {!home && !bare && !floor && <button className="flex items-center border-0 bg-transparent p-0 text-accent font-semibold text-[13.5px] [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] self-start gap-1.5 -mb-2 in-[.m-app]:relative in-[.m-app]:after:content-[''] in-[.m-app]:after:absolute in-[.m-app]:after:left-1/2 in-[.m-app]:after:top-1/2 in-[.m-app]:after:w-[max(100%,_44px)] in-[.m-app]:after:h-[max(100%,_44px)] in-[.m-app]:after:[transform:translate(-50%,_-50%)]" onClick={() => window.history.length > 1 ? window.history.back() : nav({ to: homeFor(me.role) })}><Icon name="back" size={18} />Back</button>}
        {children}
      </main>
      {!noNav && <nav className="fixed left-0 right-0 bottom-0 z-30 pt-2 px-4 pb-[calc(14px_+_env(safe-area-inset-bottom))] bg-bg print:hidden! [&>div]:h-14.5 [&>div]:rounded-[29px] [&>div]:bg-chip [&>div]:p-1.25 [&>div]:flex [&>div]:gap-1 [&_button]:flex-1 [&_button]:h-12 [&_button]:border-0 [&_button]:rounded-brand-24 [&_button]:bg-transparent [&_button]:text-muted [&_button]:flex [&_button]:items-center [&_button]:justify-center [&_button]:gap-1 [&_button]:p-0 [&_button]:[transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease)] [&_button.on]:bg-[#2c2c31] [&_button.on]:text-fg [&_button.cta]:flex-[1.3] [&_button.cta]:bg-brand [&_button.cta]:text-brand-fg [&_button.cta]:font-bold [&_button.cta]:text-[13px] [&_button:active]:[transform:scale(.96)]" aria-label="Main">
        <div>
          {tabs.map((t) => (
            <button key={t.label} aria-label={t.cta ? 'Take order' : t.label} aria-current={tabOn(t, path) ? 'page' : undefined} className={(t.cta) ? ((tabOn(t, path) || (t.profile && profile)) ? "cta on" : "cta") : ((tabOn(t, path) || (t.profile && profile)) ? "on" : "")} onClick={() => goTab(t)}>
              {t.profile ? <span className="bg-chip2 flex items-center justify-center font-semibold flex-none w-6.5 h-6.5 rounded-[13px] text-[12px]">{me.name[0]}</span> : <Icon name={t.icon} size={t.cta ? 20 : 22} sw={t.cta ? 2.4 : 1.75} />}
              {t.cta && <span>{t.label}</span>}
            </button>
          ))}
        </div>
      </nav>}

      {drawer && (
        <div className="fixed inset-0 z-50 bg-bg flex flex-col [animation:fade_var(--t-base)_var(--ease)]" role="dialog" aria-label="Menu">
          <header className="sticky top-0 z-20 flex-none h-[calc(56px_+_env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] pr-3 pb-0 pl-1 flex items-center gap-2 bg-bg print:hidden!">
            <button className="w-11 h-11 flex-none flex items-center justify-center border-0 p-0 bg-transparent rounded-[22px] text-fg [transition:transform_var(--t-fast)_var(--ease)] active:[transform:scale(.94)]" aria-label="Close menu" onClick={() => setDrawer(false)}><Icon name="x" size={22} /></button>
            <span className="font-brand font-bold flex-1 text-center text-[20px] in-[.top]:text-[22px]">DineOS</span><span className="w-11 h-11 flex-none flex items-center justify-center border-0 p-0 bg-transparent rounded-[22px] text-fg [transition:transform_var(--t-fast)_var(--ease)] active:[transform:scale(.94)]" />
          </header>
          <div className="flex-1 min-h-0 overflow-y-auto pt-1 px-3 pb-[calc(16px_+_env(safe-area-inset-bottom))] flex flex-col">
            <button className="flex items-center gap-3 p-3 border-0 rounded-brand-16 bg-card text-left text-fg" onClick={() => { setDrawer(false); if (floor) setProfile(true); else nav({ to: '/admin/profile' }); }}>
              <span className="bg-chip2 flex items-center justify-center flex-none w-11 h-11 rounded-[22px] text-[16px] font-bold">{me.name[0]}</span>
              <span className="flex-1 min-w-0"><span className="font-semibold block">{me.name}</span><span className="text-muted text-[12.5px]">{ROLE_LABEL[me.role]} · Spice Garden</span></span>
              <Icon name="chev" size={16} />
            </button>
            {items.filter((it) => it.length === 1 || it[2] !== '/admin/stations').map((it, i) => it.length === 1
              ? <div key={i} className="font-brand text-[12px] font-bold text-dim pt-4 px-3 pb-1.5">{it[0]}</div>
              : <Link key={i} to={it[2]} className={(path === it[2] || path.startsWith(it[2] + '/')) ? "flex items-center gap-3.5 h-13 py-0 px-3 border-0 rounded-[14px] text-[16px] [transition:background-color_var(--t-base)_var(--ease),_transform_var(--t-fast)_var(--ease)] text-accent bg-chip font-semibold active:[transform:scale(.98)] on" : "flex items-center gap-3.5 h-13 py-0 px-3 border-0 rounded-[14px] bg-transparent text-[16px] font-medium text-muted [transition:background-color_var(--t-base)_var(--ease),_transform_var(--t-fast)_var(--ease)] active:[transform:scale(.98)]"}><Icon name={it[0]} size={22} />{it[1]}</Link>)}
            <button className="flex items-center gap-3.5 h-13 py-0 px-3 border-0 rounded-[14px] bg-transparent text-[16px] text-muted [transition:background-color_var(--t-base)_var(--ease),_transform_var(--t-fast)_var(--ease)] mt-auto font-semibold active:[transform:scale(.98)]" onClick={logout}>Sign out</button>
          </div>
        </div>
      )}
      {profile && !floor && (
        <Modal title="Profile" onClose={() => setProfile(false)}>
          <div className="flex items-center gap-2.5"><span className="bg-chip2 flex items-center justify-center flex-none w-11 h-11 rounded-[22px] text-[16px] font-bold">{me.name[0]}</span><div><div className="font-semibold">{me.name}</div><div className="text-muted text-[12.5px]">{floor ? ROLE_LABEL[me.role] : ROLE_LABEL[me.role] + ' · Spice Garden'}</div></div></div>
          {!floor && <Link to="/admin/settings" className="py-0 px-4.5 font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] bg-transparent border border-edge text-fg w-full h-12 rounded-brand-24 text-[15px] active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11">Settings</Link>}
          <button className="py-0 px-4.5 font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] bg-transparent border border-edge text-red w-full h-12 rounded-brand-24 text-[15px] active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11" onClick={logout}>Log out</button>
        </Modal>
      )}
    </div>
  );
}

export function Shell({ children, roles }: { children: ReactNode; roles: string[] }) {
  const { token, staff, signedIn } = useSession();
  const s = signedIn ? { token: token!, staff: staff! } : null;
  const signOut = useLogout();
  const nav = useNavigate();
  const mobile = useIsMobile();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const online = useLive(s?.token);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!s) nav({ to: path.startsWith('/staff') ? '/staff' : '/admin/login' });
    else if (!roles.includes(s.staff.role)) nav({ to: homeFor(s.staff.role) });
  }, []);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.menu-wrap')) setOpen(false); };
    document.addEventListener('click', close); return () => document.removeEventListener('click', close);
  }, []);
  if (!s || !roles.includes(s.staff.role)) return null;
  const me = s.staff;
  const on = useGate();
  const items = visibleNav(NAV[me.role === 'owner' ? 'manager' : me.role], on);
  const logout = async () => { await signOut.mutateAsync(); nav({ to: loginFor(me.role) }); };
  const sub = me.role === 'waiter' ? 'Waiter' : me.role === 'chef' ? 'Chef' : ROLE_LABEL[me.role] + ' · Spice Garden';
  if (mobile) return <MeCtx.Provider value={me}><MobileShell me={me} online={online} path={path} logout={logout}>{children}</MobileShell></MeCtx.Provider>;
  return (
    <MeCtx.Provider value={me}>
      <header className="h-16 py-0 px-6 flex items-center gap-3.5 sticky top-0 bg-bg z-20 phone:py-0 phone:px-3 [&_.role]:text-muted [&_.role]:text-[15px] [&_.role]:font-semibold top">
        <Link to={homeFor(me.role)} className="font-brand font-bold in-[.top]:text-[22px]">DineOS</Link>
        <span className="role">{ROLE_LABEL[me.role]}</span>
        <span className="flex-1 min-w-0" />
        {isManagerTeam(me.role) && <label className="flex items-center gap-2 h-10 w-80 max-w-[36vw] py-0 px-3.5 rounded-brand-20 bg-chip text-muted phone:hidden [&_input]:flex-1 [&_input]:min-w-0 [&_input]:border-0 [&_input]:[outline:0] [&_input]:bg-transparent"><Icon name="search" size={18} /><input type="search" aria-label="Search" placeholder="Search orders, dishes, tables" onKeyDown={(e) => { if (e.key === 'Enter') nav({ to: '/admin/orders', search: { q: (e.target as HTMLInputElement).value } as any }); }} /></label>}
        <span className="flex-1 min-w-0" />
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted"><span className="w-2 h-2 rounded-[4px] inline-block flex-none [transition:background-color_var(--t-base)_var(--ease)]" style={{ background: online ? 'var(--color-green)' : 'var(--color-amber)' }} />{online ? 'Live' : 'Connecting'}</span>
        {me.role === 'waiter' && on('/staff/w/alerts') && <Link to="/staff/w/alerts" className="w-11 h-11 flex items-center justify-center border-0 bg-transparent relative rounded-[22px] [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] [&_.badge]:absolute [&_.badge]:top-2.75 [&_.badge]:right-3 [&_.badge]:w-2 [&_.badge]:h-2 [&_.badge]:rounded-[4px] [&_.badge]:bg-brand active:[transform:scale(.98)]" aria-label="Alerts"><Icon name="bell" size={22} /></Link>}
        <div className="menu-wrap relative [&>button]:border-0 [&>button]:p-0 [&>button]:bg-transparent">
          <button onClick={() => setOpen(!open)} aria-label="Account menu" aria-expanded={open}><span className="w-9 h-9 rounded-[18px] bg-chip2 flex items-center justify-center font-semibold flex-none">{me.name[0]}</span></button>
          {open && (
            <div className="absolute right-0 top-11.5 w-60 p-1.5 rounded-[14px] bg-card border border-line2 shadow-[0_12px_32px_rgba(0,0,0,.5)] z-40 [&_.who]:pt-2.5 [&_.who]:px-3 [&_.who]:pb-3 [&_.who]:border-b [&_.who]:border-b-line2 [&_.who]:mb-1.5 [&_a]:flex [&_a]:items-center [&_a]:gap-2.5 [&_a]:w-full [&_a]:h-10 [&_a]:py-0 [&_a]:px-3 [&_a]:rounded-brand-8 [&_a]:border-0 [&_a]:bg-transparent [&_a]:text-[14px] [&_a]:text-left [&_button.item]:flex [&_button.item]:items-center [&_button.item]:gap-2.5 [&_button.item]:w-full [&_button.item]:h-10 [&_button.item]:py-0 [&_button.item]:px-3 [&_button.item]:rounded-brand-8 [&_button.item]:border-0 [&_button.item]:bg-transparent [&_button.item]:text-[14px] [&_button.item]:text-left [&_a:hover]:bg-chip [&_button.item:hover]:bg-chip [&_hr]:border-0 [&_hr]:h-0.25 [&_hr]:bg-line2 [&_hr]:my-1.5 [&_hr]:mx-0" role="menu">
              <div className="who"><div className="font-semibold">{me.name}</div><div className="text-dim text-[12.5px]">{sub}</div></div>
              {isManagerTeam(me.role) && <Link to="/admin/settings"><Icon name="settings" size={18} />Settings</Link>}
              <hr />
              <button className="text-red item" onClick={logout}><Icon name="logout" size={18} />Log out</button>
            </div>
          )}
        </div>
      </header>
      <div className="flex items-start phone:flex-col">
        <nav className="flex-none w-59 pt-2 px-3 pb-6 sticky top-16 phone:w-full phone:static phone:flex phone:overflow-x-auto phone:gap-1 phone:py-0 phone:px-3 [&_.sec]:font-brand [&_.sec]:text-[12px] [&_.sec]:font-bold [&_.sec]:text-dim [&_.sec]:pt-3.5 [&_.sec]:px-3.5 [&_.sec]:pb-1.5 [&_a]:flex [&_a]:items-center [&_a]:gap-3 [&_a]:h-11 [&_a]:py-0 [&_a]:px-3.5 [&_a]:rounded-brand-12 [&_a]:text-[14.5px] [&_a]:font-medium [&_a]:text-muted [&_a:hover]:text-fg [&_a.active]:text-accent [&_a.active]:bg-chip [&_a.active]:font-semibold [&_a_.count]:ml-auto [&_a_.count]:text-[12.5px] [&_a_.count]:text-accent [&_a_.count]:font-semibold phone:[&_.sec]:hidden phone:[&_a]:flex-none phone:[&_a]:h-10 [&_a]:[transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)]" aria-label="Main">
          {items.map((it, i) => it.length === 1
            ? <div key={i} className="sec">{it[0]}</div>
            : <Link key={i} to={it[2]} className={(path === it[2] || (it[2] !== '/staff/w' && it[2] !== '/staff/c' && path.startsWith(it[2] + '/'))) ? "active" : ""}><Icon name={it[0]} />{it[1]}</Link>)}
        </nav>
        <main key={path} className="flex-1 min-w-0 pt-6 px-10 pb-16 max-w-305 flex flex-col gap-7 phone:pt-4 phone:px-4 phone:pb-12 [animation:page-in_220ms_var(--ease)_backwards]">
          {path !== homeFor(me.role) && <button className="flex items-center border-0 bg-transparent p-0 text-accent font-semibold text-[13.5px] [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] in-[.m-app]:relative in-[.m-app]:after:content-[''] in-[.m-app]:after:absolute in-[.m-app]:after:left-1/2 in-[.m-app]:after:top-1/2 in-[.m-app]:after:w-[max(100%,_44px)] in-[.m-app]:after:h-[max(100%,_44px)] in-[.m-app]:after:[transform:translate(-50%,_-50%)] gap-1.5 mb-2.5" onClick={() => window.history.length > 1 ? window.history.back() : nav({ to: homeFor(me.role) })}><Icon name="back" size={18} />Back</button>}
          {children}
        </main>
      </div>
    </MeCtx.Provider>
  );
}

