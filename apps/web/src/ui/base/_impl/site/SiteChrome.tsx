import { Link } from '@tanstack/react-router';
import type { Tenant } from '@dineos/core';

/** Top bar of the public pages: logo (or the name in the brand font) and two links */
export function SiteHeader({ tenant, here }: { tenant: Tenant | undefined; here: 'home' | 'menu' }) {
  const link = 'inline-flex items-center min-h-11 px-3 text-muted hover:text-fg [transition:color_var(--t-base)_var(--ease)]';
  return (
    <header className="flex items-center justify-between gap-3 px-5 py-2 border-b border-b-line2 phone:px-4">
      <Link to="/" className="inline-flex items-center min-h-11">
        {tenant?.branding.logoUrl
          ? <img src={tenant.branding.logoUrl} alt={tenant.name} className="h-9 w-auto max-w-[180px] object-contain" />
          : <span className="font-brand font-bold text-[20px] text-fg">{tenant?.name ?? ''}</span>}
      </Link>
      <nav className="flex items-center" aria-label="Main">
        <Link to="/" className={link + (here === 'home' ? ' text-fg' : '')}>Home</Link>
        <Link to="/menu" className={link + (here === 'menu' ? ' text-fg' : '')}>Menu</Link>
      </nav>
    </header>
  );
}

/** Bottom of the public pages */
export function SiteFooter({ name }: { name: string }) {
  return (
    <footer className="px-5 py-8 border-t border-t-line2 text-dim text-[12.5px] flex flex-wrap items-center justify-between gap-x-6 gap-y-1 phone:px-4">
      <span>© {name}</span>
      <span className="flex items-center">
        <Link to="/staff" className="inline-flex items-center min-h-11 px-2 text-muted hover:text-fg">Staff login</Link>
        <Link to="/admin/login" className="inline-flex items-center min-h-11 px-2 text-dim text-[11.5px] hover:text-fg">Owner login</Link>
      </span>
    </footer>
  );
}

/** A small veg / non-veg dot */
export const VegDot = ({ veg }: { veg: boolean }) => (
  <span role="img" aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'} className={'inline-block w-3 h-3 rounded-[3px] border-2 shrink-0 ' + (veg ? 'border-green' : 'border-red')} />
);
