import { useState, type FormEvent } from 'react';
import { usePublicSite } from '@dineos/core';
import { DemoFill } from '../demo';

/** "Find your restaurant": staff type the restaurant code (the part before -dineos) and get its address. */
export function Find() {
  const site = usePublicSite();
  const [code, setCode] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setUrl(null); setBusy(true);
    try { setUrl((await site.find.mutateAsync(code)).url); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="max-w-[480px] mx-auto px-8 py-16 phone:px-5 phone:py-10">
      <h1 className="font-brand font-bold text-[30px] m-0 phone:text-[26px]">Find your restaurant</h1>
      <p className="text-muted mt-2 mb-8">Type your restaurant code. It is the first part of your address, for example <b className="text-fg">spicegarden</b> for spicegarden-dineos.scaleagee.com.</p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <input className="w-full h-11.5 px-3.5 rounded-brand-12 border border-edge bg-chip text-fg [outline:0] focus:border-accent" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Restaurant code" autoCapitalize="none" spellCheck={false} autoFocus required maxLength={60} />
        <div className="flex gap-4 flex-wrap">{['demo', 'xyz', 'testcafe'].map((c) => <DemoFill key={c} label={`Fill ${c}`} onFill={() => { setCode(c); setUrl(null); setErr(''); }} />)}</div>
        {err && <div className="text-red text-[13.5px]" role="alert">{err}</div>}
        <button className="h-12 rounded-brand-24 border-0 bg-brand text-brand-fg font-semibold text-[15px] active:enabled:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]" disabled={busy}>{busy ? 'Looking…' : 'Find'}</button>
      </form>
      {url && (
        <a href={url} className="mt-8 flex items-center justify-between py-4 border-y border-y-line2 stagger">
          <span><span className="text-dim text-[12.5px] block">Your restaurant</span><span className="font-semibold">{new URL(url).host}</span></span>
          <span className="text-accent font-semibold">Open →</span>
        </a>
      )}
    </div>
  );
}
