import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { money, useTenant, usePublicMenu } from '@dineos/core';
import { Loading } from '../../ui';
import { SiteFooter, SiteHeader, VegDot } from './_impl/site/SiteChrome';
import { useSeo } from './_impl/site/useSeo';

/** The restaurant's public menu: read-only, available dishes only */
export default function PublicMenu() {
  const t = useTenant();
  const menu = usePublicMenu();
  const tenant = t.data;
  const name = tenant?.name ?? '';
  const cats = menu.data ?? [];
  const [active, setActive] = useState<number | null>(null);

  useSeo({ title: `${name} menu`, description: `The menu at ${name}${tenant?.city ? ', ' + tenant.city : ''}: dishes and prices.`, image: tenant?.landing.heroImage || tenant?.branding.logoUrl, path: '/menu', restaurant: { name, address: tenant?.landing.address || tenant?.address, telephone: tenant?.landing.phone } });

  const go = (id: number) => { setActive(id); document.getElementById('cat-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return (
    <div className="min-h-screen flex flex-col bg-bg text-fg">
      <SiteHeader tenant={tenant} here="menu" />
      <main className="flex-1 max-w-[760px] mx-auto w-full px-5 pb-12 phone:px-4">
        <div className="pt-8 pb-4 flex items-baseline justify-between gap-3">
          <h1 className="font-brand font-bold text-[32px] m-0 phone:text-[26px]">Menu</h1>
          <Link to="/" className="text-accent font-semibold inline-flex items-center min-h-11">← Home</Link>
        </div>

        {menu.isLoading ? <Loading /> : cats.length === 0 ? (
          <div className="py-16 text-center text-muted">The menu is being updated. Please check back soon.</div>
        ) : (
          <>
            <nav aria-label="Categories" className="sticky top-0 z-10 bg-bg -mx-5 px-5 py-2 flex gap-2 overflow-x-auto border-b border-b-line2 phone:-mx-4 phone:px-4">
              {cats.map((c) => (
                <button key={c.id} onClick={() => go(c.id)} className={'h-11 px-4 rounded-full border whitespace-nowrap shrink-0 font-medium ' + (active === c.id ? 'bg-fg text-bg border-fg' : 'border-edge text-muted bg-transparent')}>{c.name}</button>
              ))}
            </nav>
            {cats.map((c) => (
              <section key={c.id} id={'cat-' + c.id} className="pt-8 scroll-mt-16">
                <h2 className="font-brand font-bold text-[22px] m-0 mb-1">{c.name}</h2>
                {c.dishes.map((d) => (
                  <div key={d.id} className="flex items-start gap-3 py-3.5 border-b border-b-line2 stagger">
                    <span className="mt-[5px]"><VegDot veg={d.veg} /></span>
                    <div className="flex-1 min-w-0"><div className="font-semibold">{d.name}</div>{d.description && <div className="text-muted text-[13px] mt-0.5">{d.description}</div>}</div>
                    <span className="font-semibold whitespace-nowrap">{money(d.price)}</span>
                  </div>
                ))}
              </section>
            ))}
          </>
        )}
      </main>
      <SiteFooter name={name} />
    </div>
  );
}
