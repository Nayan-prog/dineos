import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { api, session } from '../api';
import { btn, input, label } from '../ui';
import { usePlatformDemoMode } from '../demo';

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const viewer = usePlatformDemoMode().data?.viewer; // only the read-only demo account, and only while demo mode is on
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const r = await api('/login', { body: { email, password }, anon: true }); session.set(r); nav({ to: '/' }); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-[min(380px,100%)] flex flex-col gap-4 [animation:page-in_var(--t-base)_var(--ease)]">
        <div><span className="font-brand font-bold text-[26px]">DineOS</span> <span className="text-dim text-[12px] uppercase tracking-wide ml-1">Platform</span></div>
        <div><h1 className="m-0 text-[28px] font-bold tracking-[-.4px]">Sign in</h1><div className="text-muted mt-1">Platform team only</div></div>
        <label className={label}>Email<input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required autoComplete="username" /></label>
        <label className={label}>Password<input className={input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
        {viewer && <button type="button" data-demo-fill="" className="self-start border-0 bg-transparent p-0 text-blue text-[13px] font-semibold" onClick={() => { setEmail(viewer.email); setPassword(viewer.password); setErr(''); }}>Try the panel (demo, read-only)</button>}
        {err && <div className="text-red text-[13.5px]" role="alert">{err}</div>}
        <button className={btn + ' w-full h-12 rounded-[24px]'} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
