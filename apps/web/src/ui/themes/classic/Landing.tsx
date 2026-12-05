import { money, usePublicMenu, useTenant } from '@dineos/core';
import { useSeo } from '../../base/_impl/site/useSeo';
import { highlightDishes, hoursRows, landingOf, socialLabel, socials, telHref } from '../_parts';

const Ornament = () => <div className="flex items-center justify-center gap-4 text-dim my-10" aria-hidden="true"><span className="h-px w-24 bg-line2" /><span className="text-accent">✦</span><span className="h-px w-24 bg-line2" /></div>;
const Heading = ({ children }: { children: string }) => <h2 className="font-brand text-[13px] font-bold uppercase tracking-[.28em] text-accent m-0 mb-5 text-center">{children}</h2>;

/** Classic landing: one centred column, thin rules and ornaments, serif headings */
export default function ClassicLanding() {
  const t = useTenant();
  const menu = usePublicMenu();
  const l = landingOf(t.data);
  const name = t.data?.name ?? '';
  const logo = t.data?.branding.logoUrl;
  const dishes = highlightDishes(menu.data, l.highlightDishIds, 4);
  const rows = hoursRows(l.hours);
  useSeo({ title: name, description: l.subtitle || l.about, image: l.heroImage, restaurant: { name, address: l.address, telephone: l.phone } });
  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="max-w-3xl mx-auto px-6 pt-8 flex items-center justify-center gap-6 text-[13px] uppercase tracking-[.2em] phone:gap-3 phone:px-4">
        <a href="/" className="inline-flex items-center min-h-11 text-fg">Home</a>
        <a href="/menu" className="inline-flex items-center min-h-11 text-muted hover:text-fg">Menu</a>
        <a href="#visit" className="inline-flex items-center min-h-11 text-muted hover:text-fg">Visit</a>
      </header>
      <main className="max-w-3xl mx-auto px-6 pt-10 pb-16 phone:px-5 text-center">
        {logo && <img src={logo} alt={name} className="h-16 w-auto mx-auto mb-6 object-contain" />}
        <h1 className="font-brand font-bold text-[56px] leading-[1.05] m-0 phone:text-[36px]">{l.title}</h1>
        {l.subtitle && <p className="text-[19px] italic text-muted mt-4 mb-0 phone:text-[16px]">{l.subtitle}</p>}
        {l.heroImage && <img src={l.heroImage} alt="" className="w-full aspect-[16/9] object-cover mt-10 rounded-brand-8 border border-line2" />}
        <div className="mt-10 flex justify-center gap-3 flex-wrap">
          <a href="/menu" className="h-12 px-8 rounded-brand-8 bg-brand text-brand-fg font-semibold uppercase tracking-[.14em] text-[13px] inline-flex items-center">View the menu</a>
        </div>
        <Ornament />

        {l.about && (<><Heading>About us</Heading><p className="text-[18px] leading-[1.8] max-w-[58ch] mx-auto m-0 whitespace-pre-line text-left phone:text-[16px]">{l.about}</p><Ornament /></>)}

        {dishes.length > 0 && (
          <>
            <Heading>From our kitchen</Heading>
            <ul className="list-none p-0 m-0 max-w-xl mx-auto text-left">
              {dishes.map((d) => (
                <li key={d.id} className="py-3 border-b border-dotted border-edge last:border-b-0">
                  <div className="flex items-baseline gap-3"><span className="font-brand font-bold text-[18px]">{d.name}</span><span className="flex-1 border-b border-dotted border-edge translate-y-[-4px]" /><span className="text-accent font-semibold">{money(d.price)}</span></div>
                  {d.description && <div className="text-muted italic text-[14px] mt-0.5">{d.description}</div>}
                </li>
              ))}
            </ul>
            <Ornament />
          </>
        )}

        {l.gallery && l.gallery.length > 0 && (<><Heading>Gallery</Heading><div className="grid grid-cols-3 gap-2 phone:grid-cols-2">{l.gallery.map((src) => <img key={src} src={src} alt="" loading="lazy" className="w-full aspect-square object-cover rounded-brand-8" />)}</div><Ornament /></>)}

        <section id="visit" className="grid grid-cols-2 gap-10 text-left phone:grid-cols-1 phone:gap-8">
          <div>
            <Heading>Opening hours</Heading>
            {rows.length ? rows.map(([day, time]) => <div key={day} className="flex justify-between gap-4 py-2 border-b border-line2"><span>{day}</span><span className="text-muted">{time}</span></div>) : <div className="text-muted text-center">Please ask us.</div>}
          </div>
          <div className="text-center">
            <Heading>Find us</Heading>
            {l.address && <div className="text-[17px] leading-relaxed">{l.address}</div>}
            {l.phone && <div className="mt-2"><a href={telHref(l.phone)} className="text-accent min-h-11 inline-flex items-center">{l.phone}</a></div>}
            {l.mapLink && <a href={l.mapLink} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center min-h-11 px-6 rounded-brand-8 border border-brand text-brand font-semibold">Open in maps</a>}
          </div>
        </section>
        <Ornament />
        <p className="italic text-muted m-0">Order at your table: scan the QR code on your table.</p>
      </main>
      <footer className="border-t border-line2 px-6 py-8 text-center text-dim text-[12.5px]">
        <div className="flex flex-wrap items-center justify-center">
          {socials(l).map(([k, v]) => <a key={k} href={v} target="_blank" rel="noreferrer" className="inline-flex items-center min-h-11 px-3 text-muted hover:text-fg">{socialLabel(k)}</a>)}
          <a href="/staff" className="inline-flex items-center min-h-11 px-3 text-muted hover:text-fg">Staff login</a>
        </div>
        <div className="mt-1">© {name}</div>
      </footer>
    </div>
  );
}
