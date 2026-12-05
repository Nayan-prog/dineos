import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { isManagerTeam } from '@dineos/shared';
import { useLive, useLogout, useSession, useTenant } from '@dineos/core';
import { homeFor, Icon, loginFor, MeCtx, useIsMobile } from '../../../ui';
import BaseAdminLayout from '../../base/AdminLayout';
import { NAV, ROLE_LABEL, useGate, visibleNav } from '../../base/_impl/shell/Shell';

/**
 * Modern admin frame: a TOP navigation bar instead of the sidebar. Same role menus and plan-feature gating as the base frame;
 * on phones the base frame (drawer + bottom nav) is used unchanged.
 */
export default function ModernAdminLayout({ children }: { children: ReactNode }) {
  const mobile = useIsMobile();
  return mobile ? <BaseAdminLayout>{children}</BaseAdminLayout> : <TopNavFrame>{children}</TopNavFrame>;
}

function TopNavFrame({ children }: { children: ReactNode }) {
  const { token, staff } = useSession();
  const tenant = useTenant();
  const online = useLive(token);
  const signOut = useLogout();
  const nav = useNavigate();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const [open, setOpen] = useState(false);
  const on = useGate();
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.menu-wrap')) setOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  if (!staff || !['owner', 'manager', 'admin'].includes(staff.role)) return null;
  const me = staff;
  const logo = tenant.data?.branding.logoUrl;
  const name = tenant.data?.name ?? 'DineOS';
  // the section titles of the sidebar are not needed in a top bar: only the links
  const links = visibleNav(NAV[me.role === 'owner' ? 'manager' : me.role], on).filter((it): it is [string, string, string] => it.length > 1);
  const here = (to: string) => path === to || path.startsWith(to + '/');
  const logout = async () => { await signOut.mutateAsync(); nav({ to: loginFor(me.role) }); };
  return (
    <MeCtx.Provider value={me}>
      <header className="sticky top-0 z-30 bg-card border-b border-line2">
        <div className="mx-auto max-w-340 h-16 px-6 flex items-center gap-6">
          <Link to={homeFor(me.role)} className="flex items-center gap-2.5 flex-none">
            {logo ? <img src={logo} alt="" className="h-9 w-auto rounded-brand-8" /> : <span className="w-9 h-9 rounded-brand-10 bg-brand text-brand-fg flex items-center justify-center font-brand font-bold">{name[0]}</span>}
            <span className="font-brand font-bold text-[18px] text-fg whitespace-nowrap">{name}</span>
          </Link>
          <nav aria-label="Main" className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {links.map(([icon, label, to]) => (
              <Link key={to} to={to} aria-current={here(to) ? 'page' : undefined}
                className={'h-10 px-3.5 rounded-full inline-flex items-center gap-2 whitespace-nowrap font-medium [transition:background-color_var(--t-base)_var(--ease),color_var(--t-base)_var(--ease)] ' + (here(to) ? 'bg-brand text-brand-fg' : 'text-muted hover:text-fg hover:bg-chip')}>
                <Icon name={icon} size={17} />{label}
              </Link>
            ))}
          </nav>
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted flex-none" aria-label={online ? 'Live' : 'Connecting'}>
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: online ? 'var(--color-green)' : 'var(--color-amber)' }} />{online ? 'Live' : 'Connecting'}
          </span>
          <div className="menu-wrap relative flex-none">
            <button onClick={() => setOpen(!open)} aria-label="Account menu" aria-expanded={open} className="border-0 p-0 bg-transparent flex items-center gap-2.5 text-fg">
              <span className="w-10 h-10 rounded-full bg-chip2 flex items-center justify-center font-semibold">{me.name[0]}</span>
            </button>
            {open && (
              <div role="menu" className="absolute right-0 top-12 w-60 p-1.5 rounded-brand-16 bg-card border border-line2 shadow-[0_12px_32px_rgba(0,0,0,.35)] z-40">
                <div className="pt-2.5 px-3 pb-3 border-b border-line2 mb-1.5"><div className="font-semibold">{me.name}</div><div className="text-dim text-[12.5px]">{ROLE_LABEL[me.role]} · {name}</div></div>
                {isManagerTeam(me.role) && on('/admin/settings') && <Link to="/admin/settings" className="flex items-center gap-2.5 h-11 px-3 rounded-brand-10 text-fg hover:bg-chip"><Icon name="settings" size={18} />Settings</Link>}
                <button className="w-full flex items-center gap-2.5 h-11 px-3 rounded-brand-10 border-0 bg-transparent text-red text-left hover:bg-chip" onClick={logout}><Icon name="logout" size={18} />Log out</button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main key={path} className="mx-auto max-w-340 px-6 pt-8 pb-16 flex flex-col gap-7 [animation:page-in_220ms_var(--ease)_backwards]">
        {path !== homeFor(me.role) && (
          <button className="self-start flex items-center gap-1.5 border-0 bg-transparent p-0 text-accent font-semibold text-[13.5px]" onClick={() => (window.history.length > 1 ? window.history.back() : nav({ to: homeFor(me.role) }))}>
            <Icon name="back" size={18} />Back
          </button>
        )}
        {children}
      </main>
    </MeCtx.Provider>
  );
}
