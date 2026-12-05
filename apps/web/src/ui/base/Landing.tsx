import { Link } from '@tanstack/react-router';
import { money, useTenant, usePublicMenu } from '@dineos/core';
import { Icon } from '../../ui';
import { SiteFooter, SiteHeader, VegDot } from './_impl/site/SiteChrome';
import { useSeo } from './_impl/site/useSeo';

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const SOCIAL: [key: 'instagram' | 'facebook' | 'x' | 'website', label: string][] = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['x', 'X'], ['website', 'Website']];

/** The restaurant's own website: hero, about, highlights, hours, address, gallery, QR note */
export default function Landing() {
  const t = useTenant();
  const menu = usePublicMenu();
  const tenant = t.data;
  const l = tenant?.landing ?? {};
  const name = tenant?.name ?? '';
  const address = l.address || [tenant?.address, tenant?.city].filter(Boolean).join(', ');
  const all = (menu.data ?? []).flatMap((c) => c.dishes);
  const picked = (l.highlightDishIds ?? []).map((id) => all.find((d) => d.id === id)).filter((d): d is NonNullable<typeof d> => !!d);
  const highlights = picked.length ? picked : all.slice(0, 4);
  const hours = (l.hours ?? '').split('\n').map((r) => r.trim()).filter(Boolean).map((r) => { const i = r.indexOf('  '); return i > 0 ? [r.slice(0, i).trim(), r.slice(i).trim()] : [r, '']; });
  const socials = SOCIAL.filter(([k]) => l.social?.[k]);
  const phoneHref = l.phone ? 'tel:' + l.phone.replace(/[^+\d]/g, '') : '';

  useSeo({
    title: [name, tenant?.city].filter(Boolean).join(' · '),
    description: clip(l.heroSubtitle || l.about || `${name}: menu, opening hours and how to order at your table.`, 160),
    image: l.heroImage || tenant?.branding.logoUrl,
    restaurant: { name, address: address || undefined, telephone: l.phone },
  });

  const h2 = 'font-brand font-bold text-[24px] m-0 mb-5 phone:text-[21px]';
  const section = 'max-w-[1040px] mx-auto w-full px-5 py-10 phone:px-4 phone:py-8';
  return (
    <div className="min-h-screen flex flex-col bg-bg text-fg">
      <SiteHeader tenant={tenant} here="home" />

      <section className="relative overflow-hidden border-b border-b-line2">
        {l.heroImage
          ? <img src={l.heroImage} alt="" className="absolute inset-0 w-full h-full object-cover opacity-45" />
          : <div className="absolute inset-0 opacity-30 [background:radial-gradient(120%_90%_at_20%_0%,var(--color-brand),transparent_60%)]" aria-hidden="true" />}
        <div className="relative max-w-[1040px] mx-auto px-5 py-24 phone:px-4 phone:py-16 [animation:rise_var(--t-base)_var(--ease)_backwards]">
          <h1 className="font-brand font-bold text-[56px] leading-[1.08] tracking-[-1px] m-0 max-w-[760px] phone:text-[36px]">{l.heroTitle || name}</h1>
          {l.heroSubtitle && <p className="text-muted text-[18px] max-w-[560px] mt-5 mb-0 phone:text-[16px]">{l.heroSubtitle}</p>}
          <Link to="/menu" className="mt-8 h-12 px-8 rounded-full bg-brand text-brand-fg font-semibold text-[15px] inline-flex items-center active:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]">See the menu</Link>
        </div>
      </section>

      <main className="flex-1">
        {l.about && (
          <section className={section}>
            <h2 className={h2}>About us</h2>
            <p className="text-muted text-[16px] leading-relaxed max-w-[680px] m-0 whitespace-pre-line">{l.about}</p>
          </section>
        )}

        {highlights.length > 0 && (
          <section className={section + ' border-t border-t-line2'}>
            <div className="flex items-baseline justify-between mb-5"><h2 className={h2 + ' !mb-0'}>From our menu</h2><Link to="/menu" className="text-accent font-semibold inline-flex items-center min-h-11">Full menu →</Link></div>
            <div className="grid grid-cols-2 gap-x-10 phone:grid-cols-1">
              {highlights.map((d) => (
                <div key={d.id} className="flex items-start gap-3 py-3.5 border-b border-b-line2 stagger">
                  <span className="mt-[5px]"><VegDot veg={d.veg} /></span>
                  <div className="flex-1 min-w-0"><div className="font-semibold">{d.name}</div>{d.description && <div className="text-muted text-[13px] mt-0.5">{d.description}</div>}</div>
                  <span className="font-semibold whitespace-nowrap">{money(d.price)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className={section + ' border-t border-t-line2 grid grid-cols-2 gap-12 phone:grid-cols-1 phone:gap-8'}>
          {hours.length > 0 && (
            <div>
              <h2 className={h2}>Opening hours</h2>
              {hours.map(([day, time], i) => (
                <div key={i} className="flex justify-between gap-4 py-2.5 border-b border-b-line2"><span className="text-muted">{day}</span><span>{time}</span></div>
              ))}
            </div>
          )}
          {(address || l.phone) && (
            <div>
              <h2 className={h2}>Find us</h2>
              {address && <p className="m-0 mb-2 whitespace-pre-line">{address}</p>}
              {l.phone && <p className="m-0 mb-2"><a href={phoneHref} className="text-accent font-semibold inline-flex items-center min-h-11">{l.phone}</a></p>}
              {l.mapLink && <a href={l.mapLink} target="_blank" rel="noreferrer" className="h-11 px-5 rounded-full border border-edge text-fg font-semibold inline-flex items-center">Open in maps</a>}
            </div>
          )}
        </section>

        {(l.gallery?.length ?? 0) > 0 && (
          <section className={section + ' border-t border-t-line2'}>
            <h2 className={h2}>Gallery</h2>
            <div className="grid grid-cols-3 gap-2 phone:grid-cols-2">
              {l.gallery!.map((src, i) => <img key={src + i} src={src} alt="" loading="lazy" className="w-full aspect-[4/3] object-cover rounded-brand-12" />)}
            </div>
          </section>
        )}

        <section className={section + ' border-t border-t-line2'}>
          <div className="flex items-center gap-4 text-muted">
            <span className="text-accent shrink-0"><Icon name="phone" size={26} /></span>
            <div><div className="font-semibold text-fg">Order at your table</div><div className="text-[14px]">Scan the QR code on your table to see the menu, order and pay from your phone.</div></div>
          </div>
          {socials.length > 0 && (
            <div className="flex flex-wrap items-center mt-4 -ml-3">
              {socials.map(([k, label]) => <a key={k} href={l.social![k]} target="_blank" rel="noreferrer" className="inline-flex items-center min-h-11 px-3 text-accent font-semibold">{label}</a>)}
            </div>
          )}
        </section>
      </main>

      <SiteFooter name={name} />
    </div>
  );
}
