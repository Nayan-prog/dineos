import { money, usePublicMenu, useTenant } from '@dineos/core';
import { useSeo } from '../../base/_impl/site/useSeo';
import { highlightDishes, hoursRows, landingOf, socialLabel, socials, telHref } from '../_parts';

/** Modern landing: a full-bleed hero, then wide alternating bands */
export default function ModernLanding() {
  const t = useTenant();
  const menu = usePublicMenu();
  const l = landingOf(t.data);
  const name = t.data?.name ?? '';
  const logo = t.data?.branding.logoUrl;
  const dishes = highlightDishes(menu.data, l.highlightDishIds, 6);
  const rows = hoursRows(l.hours);
  useSeo({ title: l.title && l.title !== name ? `${l.title} · ${name}` : name, description: l.subtitle || l.about, image: l.heroImage, restaurant: { name, address: l.address, telephone: l.phone } });
  const band = 'px-6 py-20 phone:px-5 phone:py-14';
  const inner = 'mx-auto max-w-280';
  return (
    <div className="min-h-screen bg-bg text-fg">
      <section className="relative min-h-[88vh] flex flex-col text-brand-fg bg-[linear-gradient(135deg,var(--color-brand),var(--color-bg)_85%)]" style={l.heroImage ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.35), rgba(0,0,0,.72)), url(${l.heroImage})`, backgroundSize: 'cover', backgroundPosition: 'center', color: '#fff' } : undefined}>
        <header className="flex items-center justify-between gap-3 px-6 py-3 phone:px-4">
          {logo ? <img src={logo} alt={name} className="h-10 w-auto max-w-[200px] object-contain" /> : <span className="font-brand font-bold text-[20px]">{name}</span>}
          <nav className="flex items-center gap-1" aria-label="Main">
            <a href="/menu" className="inline-flex items-center min-h-11 px-4 rounded-full font-semibold hover:bg-white/15">Menu</a>
            <a href="#visit" className="inline-flex items-center min-h-11 px-4 rounded-full font-semibold hover:bg-white/15">Visit</a>
          </nav>
        </header>
        <div className="flex-1 flex flex-col justify-center px-6 pb-24 phone:px-5 mx-auto w-full max-w-280">
          <h1 className="font-brand font-bold text-[84px] leading-[.98] tracking-[-2px] m-0 max-w-[14ch] phone:text-[46px] phone:tracking-[-1px]">{l.title}</h1>
          {l.subtitle && <p className="text-[22px] leading-snug mt-6 mb-0 max-w-[34ch] opacity-90 phone:text-[17px]">{l.subtitle}</p>}
          <div className="flex gap-3 mt-10 flex-wrap">
            <a href="/menu" className="h-13 px-8 rounded-full bg-bg text-fg font-semibold text-[16px] inline-flex items-center">See the menu</a>
            <a href="#visit" className="h-13 px-8 rounded-full border-2 border-current font-semibold text-[16px] inline-flex items-center">Find us</a>
          </div>
        </div>
      </section>

      {l.about && (
        <section className={band}>
          <div className={inner + ' grid grid-cols-[1fr_2fr] gap-12 phone:grid-cols-1 phone:gap-4'}>
            <h2 className="font-brand font-bold text-[30px] m-0 text-brand">Our story</h2>
            <p className="text-[20px] leading-relaxed m-0 whitespace-pre-line text-fg">{l.about}</p>
          </div>
        </section>
      )}

      {dishes.length > 0 && (
        <section className={band + ' bg-card'}>
          <div className={inner}>
            <div className="flex items-end justify-between mb-8 gap-4"><h2 className="font-brand font-bold text-[34px] m-0">From the menu</h2><a href="/menu" className="text-accent font-semibold min-h-11 inline-flex items-center">Full menu</a></div>
            <div className="grid grid-cols-3 gap-5 [@media(max-width:900px)]:grid-cols-2 phone:grid-cols-1">
              {dishes.map((d) => (
                <div key={d.id} className="rounded-brand-20 bg-bg border border-line2 p-6 flex flex-col gap-2 min-h-40">
                  <div className="font-brand font-bold text-[20px]">{d.name}</div>
                  {d.description && <div className="text-muted text-[14px]">{d.description}</div>}
                  <div className="mt-auto font-bold text-brand text-[18px]">{money(d.price)}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {l.gallery && l.gallery.length > 0 && (
        <section className={band}>
          <div className={inner + ' grid grid-cols-3 gap-3 phone:grid-cols-2'}>
            {l.gallery.map((src) => <img key={src} src={src} alt="" loading="lazy" className="w-full aspect-[4/3] object-cover rounded-brand-16" />)}
          </div>
        </section>
      )}

      <section id="visit" className={band + ' bg-card'}>
        <div className={inner + ' grid grid-cols-2 gap-8 phone:grid-cols-1'}>
          <div className="rounded-brand-20 bg-bg border border-line2 p-8">
            <h2 className="font-brand font-bold text-[24px] m-0 mb-4">Opening hours</h2>
            {rows.length ? rows.map(([day, time]) => <div key={day} className="flex justify-between gap-4 py-2.5 border-b border-line last:border-b-0"><span>{day}</span><span className="text-muted">{time}</span></div>) : <div className="text-muted">Ask us, we are happy to help.</div>}
          </div>
          <div className="rounded-brand-20 bg-bg border border-line2 p-8 flex flex-col gap-3">
            <h2 className="font-brand font-bold text-[24px] m-0">Find us</h2>
            {l.address && <div className="text-[17px]">{l.address}</div>}
            {l.phone && <a href={telHref(l.phone)} className="text-accent font-semibold min-h-11 inline-flex items-center">{l.phone}</a>}
            {l.mapLink && <a href={l.mapLink} target="_blank" rel="noreferrer" className="self-start h-11 px-6 rounded-full bg-brand text-brand-fg font-semibold inline-flex items-center">Open in maps</a>}
          </div>
        </div>
      </section>

      <section className={band + ' bg-brand text-brand-fg'}>
        <div className={inner + ' text-center'}>
          <h2 className="font-brand font-bold text-[34px] m-0">Order at your table</h2>
          <p className="text-[18px] mt-3 mb-0 opacity-90">Scan the QR code on your table to see the menu, order and pay from your phone.</p>
        </div>
      </section>

      <footer className="px-6 py-10 text-dim text-[13px] phone:px-5">
        <div className={inner + ' flex flex-wrap items-center justify-between gap-x-6 gap-y-1'}>
          <span>© {name}</span>
          <span className="flex flex-wrap items-center">
            {socials(l).map(([k, v]) => <a key={k} href={v} target="_blank" rel="noreferrer" className="inline-flex items-center min-h-11 px-3 text-muted hover:text-fg">{socialLabel(k)}</a>)}
            <a href="/staff" className="inline-flex items-center min-h-11 px-3 text-muted hover:text-fg">Staff login</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
