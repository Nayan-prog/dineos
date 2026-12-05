import { money, usePublicMenu, useTenant } from '@dineos/core';
import { useSeo } from '../../base/_impl/site/useSeo';

/** Classic menu: a printed menu card. Two columns of categories on desktop, one on phones; each dish is a "Name ..... price" line */
export default function ClassicPublicMenu() {
  const t = useTenant();
  const menu = usePublicMenu();
  const name = t.data?.name ?? '';
  useSeo({ title: `Menu · ${name}`, description: `The menu at ${name}`, type: 'website', path: '/menu' });
  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="max-w-4xl mx-auto px-6 pt-8 flex items-center justify-center gap-6 text-[13px] uppercase tracking-[.2em] phone:px-4">
        <a href="/" className="inline-flex items-center min-h-11 text-muted hover:text-fg">Home</a>
        <a href="/menu" className="inline-flex items-center min-h-11 text-fg">Menu</a>
      </header>
      <main className="max-w-4xl mx-auto px-6 pt-8 pb-16 phone:px-5">
        <div className="text-center mb-10">
          <h1 className="font-brand font-bold text-[46px] leading-none m-0 phone:text-[32px]">{name}</h1>
          <div className="text-accent mt-4" aria-hidden="true">✦</div>
          <div className="uppercase tracking-[.3em] text-[12px] text-muted mt-2">The menu</div>
        </div>
        {menu.isLoading && <div className="text-center text-muted">Loading…</div>}
        {menu.data && menu.data.length === 0 && <div className="text-center text-muted">The menu is being updated. Please check back soon.</div>}
        <div className="columns-2 gap-14 phone:columns-1">
          {(menu.data ?? []).map((c) => (
            <section key={c.id} className="break-inside-avoid mb-10">
              <h2 className="font-brand text-[13px] font-bold uppercase tracking-[.26em] text-accent m-0 pb-2 border-b border-brand mb-4 [font-variant:small-caps]">{c.name}</h2>
              {c.dishes.map((d) => (
                <div key={d.id} className="mb-4">
                  <div className="flex items-baseline gap-2">
                    <span className="font-brand font-bold text-[17px]">{d.name}</span>
                    <span className="flex-1 border-b border-dotted border-edge translate-y-[-4px]" aria-hidden="true" />
                    <span className="font-semibold text-fg whitespace-nowrap">{money(d.price)}</span>
                  </div>
                  {d.description && <div className="text-muted italic text-[14px] mt-0.5 pr-14">{d.description}</div>}
                </div>
              ))}
            </section>
          ))}
        </div>
      </main>
      <footer className="border-t border-line2 px-6 py-8 text-center text-dim text-[12.5px]">
        <a href="/staff" className="inline-flex items-center min-h-11 px-3 text-muted hover:text-fg">Staff login</a>
        <div>© {name}</div>
      </footer>
    </div>
  );
}
