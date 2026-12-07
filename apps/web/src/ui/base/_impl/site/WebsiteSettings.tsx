import { DemoFill } from '../../../../demo';
import { useEffect, useState, type ChangeEvent } from 'react';
import { useTenant, usePublicMenu, useWebsite, type LandingContent } from '@dineos/core';

const input = 'w-full h-11 px-3.5 rounded-brand-12 border border-edge bg-chip text-fg [outline:0] focus:border-brand';
const label = 'flex flex-col gap-1.5 text-[13px] text-muted';
const ghost = 'h-11 px-4 rounded-full border border-edge bg-transparent text-fg font-semibold inline-flex items-center justify-center cursor-pointer';
const SOCIAL: [key: 'instagram' | 'facebook' | 'x' | 'website', label: string][] = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['x', 'X'], ['website', 'Website']];
const MAX_HIGHLIGHTS = 12;

/** Owner and manager: edit the restaurant's website content and logo. Theme, colours and screen overrides are the platform team's. */
export default function WebsiteSettings() {
  const tenant = useTenant().data;
  const menu = usePublicMenu();
  const { save, upload } = useWebsite();
  const [l, setL] = useState<LandingContent>({});
  const [logo, setLogo] = useState('');
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (tenant && !ready) { setL(tenant.landing); setLogo(tenant.branding.logoUrl ?? ''); setReady(true); } }, [tenant, ready]);
  if (!tenant) return null;

  const set = <K extends keyof LandingContent>(k: K, v: LandingContent[K]) => setL((x) => ({ ...x, [k]: v }));
  const text = (k: 'heroTitle' | 'heroSubtitle' | 'about' | 'hours' | 'address' | 'phone' | 'mapLink') => (e: { target: { value: string } }) => set(k, e.target.value);
  const picked = l.highlightDishIds ?? [];
  const toggle = (id: number) => set('highlightDishIds', picked.includes(id) ? picked.filter((x) => x !== id) : picked.length >= MAX_HIGHLIGHTS ? picked : [...picked, id]);
  const send = async (file: File | undefined) => { if (!file) throw new Error('none'); return (await upload.mutateAsync(file)).url; };
  const pick = (then: (url: string) => void) => async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { setMsg(null); then(await send(f)); } catch (x) { setMsg({ ok: false, text: (x as Error).message }); }
  };
  const submit = async () => {
    setMsg(null);
    try { await save.mutateAsync({ landing: l, logoUrl: logo }); setMsg({ ok: true, text: 'Saved. Your website is updated.' }); }
    catch (x) { setMsg({ ok: false, text: (x as Error).message }); }
  };

  const pic = (url: string, onRemove: () => void, alt: string) => (
    <div className="relative">
      <img src={url} alt={alt} className="w-24 h-18 object-cover rounded-brand-8 border border-line2" />
      <button type="button" onClick={onRemove} aria-label={'Remove ' + alt} className="absolute -top-2 -right-2 w-8 h-8 rounded-full border border-edge bg-bg text-fg">×</button>
    </div>
  );
  const dishes = (menu.data ?? []).flatMap((c) => c.dishes);

  return (
    <section className="flex flex-col gap-4" aria-label="Website">
      <div><h2 className="font-brand font-bold text-[20px] m-0">Website</h2><div className="text-muted">What visitors see on your home page. Colours and layout are set by the DineOS team.</div></div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-muted">Logo</span>
        <div className="flex items-center gap-3 flex-wrap">
          {logo ? pic(logo, () => setLogo(''), 'logo') : <span className="text-dim">No logo yet</span>}
          <label className={ghost}>{upload.isPending ? 'Uploading…' : 'Choose logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={pick(setLogo)} /></label>
        </div>
      </div>

      <DemoFill onFill={() => setL((x) => ({ ...x, heroTitle: 'Good food, slowly', heroSubtitle: 'Cooked fresh to order, served to your table', about: 'A neighbourhood restaurant with a small kitchen and a short menu that changes with the season. Scan the QR on your table to order.', hours: 'Mon to Fri  12:00 to 23:00\nSat and Sun  11:00 to 23:30', address: 'FC Road, Pune', phone: '+91 98765 43210', mapLink: 'https://maps.google.com/?q=FC+Road+Pune' }))} />
      <label className={label}>Headline<input className={input} value={l.heroTitle ?? ''} onChange={text('heroTitle')} maxLength={120} placeholder={tenant.name} /></label>
      <label className={label}>Sub-headline<input className={input} value={l.heroSubtitle ?? ''} onChange={text('heroSubtitle')} maxLength={240} /></label>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-muted">Header picture</span>
        <div className="flex items-center gap-3 flex-wrap">
          {l.heroImage ? pic(l.heroImage, () => set('heroImage', ''), 'header picture') : <span className="text-dim">No picture: a colour wash is used</span>}
          <label className={ghost}>Choose picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={pick((u) => set('heroImage', u))} /></label>
        </div>
      </div>
      <label className={label}>About us<textarea className={input + ' h-28 py-3 resize-none'} value={l.about ?? ''} onChange={text('about')} maxLength={2000} /></label>
      <label className={label}>Opening hours (one line per row, put two spaces between the days and the time)<textarea className={input + ' h-24 py-3 resize-none'} value={l.hours ?? ''} onChange={text('hours')} maxLength={500} placeholder={'Mon to Fri  12:00 to 23:00'} /></label>
      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
        <label className={label}>Address<input className={input} value={l.address ?? ''} onChange={text('address')} maxLength={240} placeholder={[tenant.address, tenant.city].filter(Boolean).join(', ')} /></label>
        <label className={label}>Phone<input className={input} type="tel" value={l.phone ?? ''} onChange={text('phone')} maxLength={40} /></label>
      </div>
      <label className={label}>Map link<input className={input} type="url" value={l.mapLink ?? ''} onChange={text('mapLink')} maxLength={500} placeholder="https://maps.google.com/…" /></label>
      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
        {SOCIAL.map(([k, name]) => (
          <label key={k} className={label}>{name}<input className={input} type="url" value={l.social?.[k] ?? ''} onChange={(e) => set('social', { ...l.social, [k]: e.target.value })} maxLength={500} placeholder="https://" /></label>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-muted">Dishes to show on the home page ({picked.length} of {MAX_HIGHLIGHTS})</span>
        {dishes.length === 0 ? <span className="text-dim">No available dishes yet.</span> : (
          <div className="grid grid-cols-2 gap-x-6 phone:grid-cols-1 max-h-72 overflow-y-auto border border-line2 rounded-brand-12 px-3">
            {dishes.map((d) => (
              <label key={d.id} className="flex items-center gap-3 min-h-11 text-fg">
                <input type="checkbox" className="w-5 h-5 accent-brand" checked={picked.includes(d.id)} onChange={() => toggle(d.id)} disabled={!picked.includes(d.id) && picked.length >= MAX_HIGHLIGHTS} />{d.name}
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-muted">Gallery</span>
        <div className="flex items-center gap-3 flex-wrap">
          {(l.gallery ?? []).map((u, i) => <span key={u + i}>{pic(u, () => set('gallery', (l.gallery ?? []).filter((_, j) => j !== i)), 'gallery picture ' + (i + 1))}</span>)}
          {(l.gallery?.length ?? 0) < 12 && <label className={ghost}>Add picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={pick((u) => set('gallery', [...(l.gallery ?? []), u]))} /></label>}
        </div>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <button type="button" onClick={submit} disabled={save.isPending || upload.isPending} className="h-11 px-6 rounded-full border-0 bg-brand text-brand-fg font-semibold">{save.isPending ? 'Saving…' : 'Save website'}</button>
        {msg && <span role="status" className={msg.ok ? 'text-green' : 'text-red'}>{msg.text}</span>}
      </div>
    </section>
  );
}
