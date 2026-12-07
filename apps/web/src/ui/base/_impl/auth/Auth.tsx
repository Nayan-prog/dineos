import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useLogin, usePinLogin } from '@dineos/core';
import { homeFor, Icon, useIsMobile } from '../../../../ui';
import { DemoButton, useDemoLogin } from '../../../../demo';
import { MEmail, MPin, MWelcome, type Role } from './MobileAuth';

function Split({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen grid grid-cols-[1fr_1fr] phone:grid-cols-[1fr]">
      <div className="p-12 flex flex-col justify-between border-r border-r-line2 phone:hidden [&_h2]:text-[44px] [&_h2]:leading-[1.1] [&_h2]:tracking-[-1px] [&_h2]:m-0">
        <span className="font-brand font-bold in-[.top]:text-[22px] text-[24px]!">DineOS</span>
        <div>
          <h2>Run your restaurant<br /><span className="text-muted">from one screen.</span></h2>
          <div className="mt-9 flex flex-col">
            {[['01', 'Orders from the table QR go straight to the right station'], ['02', 'Chefs share one queue per station, oldest first'], ['03', 'Waiters get food-ready and guest calls, with hand-off']].map(([n, t]) => (
              <div key={n} className="flex items-center gap-3.5 py-3.5 px-0 border-b border-b-line stagger last:border-b-0"><span className="text-dim font-bold">{n}</span><span className="text-muted">{t}</span></div>
            ))}
          </div>
        </div>
        <span className="text-dim text-[12.5px]">Spice Garden · FC Road, Pune</span>
      </div>
      <div className="flex items-center justify-center p-8"><div className="w-[min(400px,_100%)] flex flex-col gap-4">{children}</div></div>
    </div>
  );
}

/** kind "admin": owner / manager / admin (email + password) at /admin/login. kind "staff": waiter / chef (phone + PIN) at /staff. */
export function Login({ kind = 'admin' }: { kind?: 'admin' | 'staff' }) {
  const nav = useNavigate();
  const mobile = useIsMobile();
  const emailLogin = useLogin(); const pinLogin = usePinLogin();
  const demoLogin = useDemoLogin(); // demo restaurants only
  // one sign-in call for the desktop forms and the phone screens (the hook saves the session)
  const signIn = (kind: 'pin' | 'email', a: string, b: string) => (kind === 'pin' ? pinLogin.mutateAsync({ phone: a, pin: b }) : emailLogin.mutateAsync({ email: a, password: b }));
  const [mode, setMode] = useState<null | 'email' | 'pin'>(kind === 'staff' ? 'pin' : null);
  const [role, setRole] = useState(kind === 'staff' ? 'Staff' : 'Owner');
  const toStaff = () => nav({ to: '/staff' });
  const toAdmin = () => nav({ to: '/admin/login' });
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await signIn(mode === 'pin' ? 'pin' : 'email', a.trim(), b);
      nav({ to: homeFor(r.staff.role) });
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  if (mobile) {
    const phoneSignIn = async (kind: 'pin' | 'email', a: string, b: string) => {
      try { const r = await signIn(kind, a, b); nav({ to: homeFor(r.staff.role) }); } catch (x) { return (x as Error).message; }
    };
    if (mode === 'email') return <MEmail role={role.toLowerCase() as Role} demoLogin={demoLogin} onBack={() => setMode(null)} onStaff={toStaff} submit={(e, p) => phoneSignIn('email', e, p)} />;
    if (mode === 'pin') return <MPin demoLogin={demoLogin} onBack={toAdmin} onManager={toAdmin} submit={(ph, pin) => phoneSignIn('pin', ph, pin)} />;
    return <MWelcome onRole={(r) => { setRole(r[0].toUpperCase() + r.slice(1)); setMode('email'); }} onStaff={toStaff} />;
  }
  if (!mode) return (
    <Split>
      <div><h1 className="m-0 text-[30px] font-bold tracking-[-.4px] phone:text-[26px]">Sign in</h1><div className="text-muted mt-1">Choose how you work at the restaurant</div></div>
      <div className="[&_a]:flex [&_a]:items-center [&_a]:gap-3.5 [&_a]:py-4 [&_a]:px-0 [&_a]:border-0 [&_a]:border-b [&_a]:border-b-line [&_a]:bg-transparent [&_a]:w-full [&_a]:text-left [&_a]:text-[16px] [&_a]:font-semibold [&_button]:flex [&_button]:items-center [&_button]:gap-3.5 [&_button]:py-4 [&_button]:px-0 [&_button]:border-0 [&_button]:border-b [&_button]:border-b-line [&_button]:bg-transparent [&_button]:w-full [&_button]:text-left [&_button]:text-[16px] [&_button]:font-semibold [&>*]:stagger">
        {['Owner', 'Manager', 'Admin'].map((r) => <button key={r} onClick={() => { setRole(r); setMode('email'); }}><span className="flex-1 min-w-0">{r}</span><Icon name="chev" size={16} /></button>)}
        <button onClick={toStaff}><span className="flex-1 min-w-0">Staff <span className="text-dim font-medium">· waiter or chef</span></span><Icon name="chev" size={16} /></button>
      </div>
    </Split>
  );
  return (
    <Split>
      <button className="border-0 bg-transparent p-0 text-accent font-semibold text-[13.5px] [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] in-[.m-app]:relative in-[.m-app]:after:content-[''] in-[.m-app]:after:absolute in-[.m-app]:after:left-1/2 in-[.m-app]:after:top-1/2 in-[.m-app]:after:w-[max(100%,_44px)] in-[.m-app]:after:h-[max(100%,_44px)] in-[.m-app]:after:[transform:translate(-50%,_-50%)] self-start" onClick={() => { if (kind === 'staff') { toAdmin(); return; } setMode(null); setErr(''); }}>← Back</button>
      <div><h1 className="m-0 text-[30px] font-bold tracking-[-.4px] phone:text-[26px]">{role} sign in</h1><div className="text-muted mt-1">{mode === 'pin' ? 'Use the phone number and PIN your manager gave you' : 'Use your work email and password'}</div></div>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <label className="flex flex-col gap-1.5 text-[13px] text-muted">{mode === 'pin' ? 'Phone number' : 'Email'}<input className="w-full h-11.5 py-0 px-3.5 rounded-brand-12 border border-edge bg-chip text-fg [outline:0] focus:border-accent" autoFocus inputMode={mode === 'pin' ? 'tel' : 'email'} value={a} onChange={(e) => setA(e.target.value)} placeholder={mode === 'pin' ? '98xxxxxxxx' : 'you@restaurant.com'} required /></label>
        <label className="flex flex-col gap-1.5 text-[13px] text-muted">{mode === 'pin' ? 'PIN' : 'Password'}<input className="w-full h-11.5 py-0 px-3.5 rounded-brand-12 border border-edge bg-chip text-fg [outline:0] focus:border-accent" type="password" inputMode={mode === 'pin' ? 'numeric' : undefined} maxLength={mode === 'pin' ? 6 : 100} value={b} onChange={(e) => setB(e.target.value)} required /></label>
        {err && <div className="text-red text-[13.5px]">{err}</div>}
        <button className="py-0 px-4.5 border-0 bg-brand text-brand-fg font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] w-full h-12 rounded-brand-24 text-[15px] active:enabled:[transform:scale(.98)] in-[.m-app]:min-h-11" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      {demoLogin && <div className="flex gap-4">{mode === 'pin'
        ? <><DemoButton label="Fill as demo waiter" onFill={() => { const [p, q] = demoLogin('pin', 'waiter'); setA(p); setB(q); }} /><DemoButton label="Fill as demo chef" onFill={() => { const [p, q] = demoLogin('pin', 'chef'); setA(p); setB(q); }} /></>
        : ['Owner', 'Manager', 'Admin'].map((r) => <DemoButton key={r} label={`Fill as demo ${r.toLowerCase()}`} onFill={() => { setRole(r); const [e, p] = demoLogin('email', r); setA(e); setB(p); setErr(''); }} />)}</div>}
    </Split>
  );
}
