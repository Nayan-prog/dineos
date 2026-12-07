import { useEffect, useRef, useState, type FormEvent } from 'react';
import { usePublicSite } from '@dineos/core';
import { A } from './main';
import { DemoFill, demoPerson, demoPhone } from '../demo';

const input = 'w-full h-11.5 px-3.5 rounded-brand-12 border border-edge bg-chip text-fg [outline:0] focus:border-accent';
const label = 'flex flex-col gap-1.5 text-[13px] text-muted';
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/g, '');

const pickName = () => ['Riverside Grill', 'Masala Lane', 'Curry Leaf', 'The Spice Shed', 'Tandoor Tales'][Math.floor(Math.random() * 5)];

type Check = { state: 'idle' | 'checking' | 'ok' | 'bad'; text: string };
const REASON: Record<string, string> = { taken: 'That address is taken.', reserved: 'That address is reserved.', invalid: 'Use letters, numbers and hyphens (not at the start or end).' };

export function Apply() {
  const [f, setF] = useState({ restaurantName: '', ownerName: '', phone: '', email: '', city: '', wantedSlug: '', message: '' });
  const [slugEdited, setSlugEdited] = useState(false);
  const [check, setCheck] = useState<Check>({ state: 'idle', text: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  const seq = useRef(0);
  const site = usePublicSite();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value, ...(k === 'restaurantName' && !slugEdited ? { wantedSlug: slugify(e.target.value) } : {}) }));

  // live check of the wanted address, 350 ms after the last keystroke
  useEffect(() => {
    const slug = f.wantedSlug.trim().toLowerCase();
    if (!slug) { setCheck({ state: 'idle', text: '' }); return; }
    setCheck({ state: 'checking', text: 'Checking…' });
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await site.checkSlug(slug);
        if (mine !== seq.current) return;
        setCheck(r.available ? { state: 'ok', text: `${new URL(r.url!).host} is available` } : { state: 'bad', text: REASON[r.reason ?? 'invalid'] });
      } catch (x) { if (mine === seq.current) setCheck({ state: 'bad', text: (x as Error).message }); }
    }, 350);
    return () => clearTimeout(t);
  }, [f.wantedSlug]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr('');
    if (check.state === 'bad') { setErr('Choose another address.'); return; }
    setBusy(true);
    try { await site.apply.mutateAsync({ ...f, wantedSlug: f.wantedSlug.trim().toLowerCase() }); setDone(true); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };

  if (done) return (
    <div className="max-w-[520px] mx-auto px-8 py-24 text-center phone:px-5 phone:py-16">
      <div className="mx-auto w-14 h-14 rounded-full border border-green text-green flex items-center justify-center text-[26px]">✓</div>
      <h1 className="font-brand font-bold text-[30px] mt-6 mb-0">Thanks, we will contact you within 24 hours</h1>
      <p className="text-muted mt-3">We have your details for <b className="text-fg">{f.restaurantName}</b>. We will call {f.phone} or write to {f.email}.</p>
      <A to="/" className="mt-8 h-11 px-6 rounded-[22px] border border-edge inline-flex items-center font-semibold">Back to home</A>
    </div>
  );

  return (
    <div className="max-w-[560px] mx-auto px-8 py-14 phone:px-5 phone:py-8">
      <h1 className="font-brand font-bold text-[32px] m-0 phone:text-[26px]">Apply for your restaurant</h1>
      <p className="text-muted mt-2 mb-8">Tell us a little about your place. We will set it up and contact you within 24 hours.</p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={label}>Restaurant name<input className={input} value={f.restaurantName} onChange={set('restaurantName')} required minLength={2} maxLength={80} autoFocus /></label>
        <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
          <label className={label}>Owner name<input className={input} value={f.ownerName} onChange={set('ownerName')} required minLength={2} maxLength={80} /></label>
          <label className={label}>Phone<input className={input} type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} required minLength={8} maxLength={15} placeholder="98xxxxxxxx" /></label>
        </div>
        <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
          <label className={label}>Email<input className={input} type="email" value={f.email} onChange={set('email')} required /></label>
          <label className={label}>City<input className={input} value={f.city} onChange={set('city')} maxLength={80} /></label>
        </div>
        <label className={label}>Wanted address
          <div className="flex items-center rounded-brand-12 border border-edge bg-chip focus-within:border-accent">
            <input className="flex-1 min-w-0 h-11.5 px-3.5 bg-transparent [outline:0] text-fg" value={f.wantedSlug} onChange={(e) => { setSlugEdited(true); setF({ ...f, wantedSlug: e.target.value.toLowerCase() }); }} required maxLength={30} placeholder="spicegarden" autoCapitalize="none" spellCheck={false} />
            <span className="pr-3.5 text-dim text-[13px] whitespace-nowrap">-dineos.scaleagee.com</span>
          </div>
          <span className={'min-h-[1.2em] text-[13px] ' + (check.state === 'ok' ? 'text-green' : check.state === 'bad' ? 'text-red' : 'text-dim')} aria-live="polite">{check.text}</span>
        </label>
        <label className={label}>Message (optional)<textarea className={input + ' h-24 py-3 resize-none'} value={f.message} onChange={set('message')} maxLength={1000} placeholder="How many tables, what you need…" /></label>
        <DemoFill onFill={() => { const owner = demoPerson(), name = pickName(); setSlugEdited(false); setF({ restaurantName: name, ownerName: owner, phone: demoPhone(), email: owner.split(' ')[0].toLowerCase() + '@example.test', city: 'Pune', wantedSlug: slugify(name) + Math.floor(Math.random() * 90 + 10), message: 'About 12 tables, two waiters and a small kitchen. We would like QR ordering.' }); }} />
        {err && <div className="text-red text-[13.5px]" role="alert">{err}</div>}
        <button className="h-12 rounded-brand-24 border-0 bg-brand text-brand-fg font-semibold text-[15px] active:enabled:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]" disabled={busy || check.state === 'bad'}>{busy ? 'Sending…' : 'Send application'}</button>
      </form>
    </div>
  );
}
