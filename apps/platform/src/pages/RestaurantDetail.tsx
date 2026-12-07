import { useState } from 'react';
import { DemoFill, demoUser, writeProps } from '../demo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { FEATURES, PLANS, type Plan } from '@dineos/shared';
import { api } from '../api';
import { ago, btn, btnDanger, btnGhost, Confirm, CopyButton, Empty, input, label, PageHead, Section, Status } from '../ui';
import { AuditList } from './Audit';
import { RestaurantLook } from './RestaurantLook';

const TABS = ['Overview', 'Features', 'Status', 'Users', 'Address & DNS', 'Look & website', 'Audit'] as const;
type Tab = (typeof TABS)[number];
const FEATURE_LABEL: Record<string, string> = { qrOrdering: 'QR ordering', kitchenQueue: 'Kitchen queue', alerts: 'Waiter alerts', shifts: 'Shifts & breaks', analytics: 'Analytics', billing: 'Billing', delivery: 'Delivery', onlinePayments: 'Online payments' };

export default function RestaurantDetail() {
  const { id } = useParams({ strict: false }) as { id: string };
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('Overview');
  const q = useQuery({ queryKey: ['tenant', id], queryFn: () => api(`/tenants/${id}`), refetchInterval: 20000 });
  const done = () => { qc.invalidateQueries({ queryKey: ['tenant', id] }); qc.invalidateQueries({ queryKey: ['tenants'] }); qc.invalidateQueries({ queryKey: ['overview'] }); qc.invalidateQueries({ queryKey: ['audit'] }); };
  if (!q.data) return <Empty text={q.isError ? 'Restaurant not found' : 'Loading…'} />;
  const t = q.data.tenant;
  return (
    <>
      <Link to="/restaurants" className="text-blue font-semibold">← Restaurants</Link>
      <PageHead title={t.name} sub={t.url} right={<Status s={t.status} />} />
      <div className="flex gap-1 mb-6 overflow-x-auto border-b border-b-line2">
        {TABS.map((x) => <button key={x} onClick={() => setTab(x)} className={'px-4 py-2.5 border-0 bg-transparent whitespace-nowrap -mb-px border-b-2 font-medium ' + (tab === x ? 'text-fg border-b-blue' : 'text-muted border-b-transparent')}>{x}</button>)}
      </div>
      {tab === 'Overview' && <OverviewTab t={t} />}
      {tab === 'Features' && <FeaturesTab t={t} done={done} />}
      {tab === 'Status' && <StatusTab t={t} done={done} />}
      {tab === 'Users' && <UsersTab t={t} />}
      {tab === 'Address & DNS' && <DnsTab t={t} done={done} />}
      {tab === 'Look & website' && <RestaurantLook id={t.id} />}
      {tab === 'Audit' && <AuditList restaurantId={t.id} />}
    </>
  );
}

function OverviewTab({ t }: { t: any }) {
  const u = t.usage;
  const stat = (n: string | number, l: string) => <div className="py-4 border-b border-b-line2 stagger"><div className="text-[28px] font-bold leading-none">{n}</div><div className="text-muted mt-1.5">{l}</div></div>;
  return (
    <>
      <div className="grid grid-cols-5 gap-x-8 phone:grid-cols-2">{stat(u.ordersToday, 'Orders today')}{stat(u.orders7d, 'Orders, last 7 days')}{stat(u.staffOnDuty, 'Staff on duty now')}{stat(u.tables, 'Tables')}{stat(ago(u.lastActivity), 'Last activity')}</div>
      <Section title="Details">
        {[['Name', t.name], ['Address', t.url], ['City', t.city], ['Plan', t.plan], ['Users', String(t.users)], ['Created', new Date(t.createdAt).toLocaleDateString('en-IN')]].map(([k, v]) => <div key={k} className="flex justify-between py-2.5 border-b border-b-line2"><span className="text-muted">{k}</span><span className="capitalize-first">{v || '—'}</span></div>)}
      </Section>
    </>
  );
}

function FeaturesTab({ t, done }: { t: any; done: () => void }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [err, setErr] = useState('');
  const toggle = useMutation({ mutationFn: (v: Record<string, boolean>) => api(`/tenants/${t.id}/features`, { method: 'PATCH', body: v }), onSuccess: done, onError: (e) => setErr((e as Error).message) });
  const setPlanM = useMutation({ mutationFn: (p: Plan) => api(`/tenants/${t.id}`, { method: 'PATCH', body: { plan: p } }), onSuccess: done });
  return (
    <>
      <Section title="Features" right={<span className="text-dim text-[12.5px]">Changes apply on the next request</span>}>
        {FEATURES.map((f) => {
          const on = !!t.features[f];
          return (
            <div key={f} className="flex items-center justify-between py-3 border-b border-b-line2">
              <span>{FEATURE_LABEL[f] ?? f}</span>
              <button role="switch" aria-checked={on} aria-label={FEATURE_LABEL[f]} onClick={() => toggle.mutate({ [f]: !on })} disabled={toggle.isPending} {...writeProps()}
                className={'relative w-11 h-6 rounded-full border-0 [transition:background-color_var(--t-base)_var(--ease)] ' + (on ? 'bg-blue2' : 'bg-chip2')}>
                <i className={'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-[#fff] [transition:transform_var(--t-base)_var(--ease)] ' + (on ? 'translate-x-5' : '')} />
              </button>
            </div>
          );
        })}
        {err && <div className="text-red text-[13.5px] mt-2">{err}</div>}
      </Section>
      <Section title="Plan">
        <div className="flex gap-2 items-center flex-wrap">
          <span className="text-muted">Current plan: <b className="text-fg capitalize">{t.plan}</b></span>
          {(Object.keys(PLANS) as Plan[]).filter((p) => p !== t.plan).map((p) => <button key={p} className={btnGhost} onClick={() => setPlan(p)} {...writeProps()}>Switch to {p}</button>)}
        </div>
        <div className="text-dim text-[12.5px] mt-2">Switching plan resets the features above to that plan's set.</div>
      </Section>
      {plan && <Confirm title={`Switch to ${plan}?`} text={`${t.name} will get exactly the features of the ${plan} plan. Any individual toggles you set will be reset.`} action="Switch plan" onYes={() => setPlanM.mutate(plan)} onClose={() => setPlan(null)} />}
    </>
  );
}

function StatusTab({ t, done }: { t: any; done: () => void }) {
  const [ask, setAsk] = useState<null | 'active' | 'suspended' | 'deactivated'>(null);
  const set = useMutation({ mutationFn: (status: string) => api(`/tenants/${t.id}/status`, { method: 'PATCH', body: { status } }), onSuccess: done });
  const info = { active: 'Everything works.', suspended: 'Paused. Nobody can sign in or order; guests and staff see "This restaurant is paused". Data is kept.', deactivated: 'Closed. Same as paused, meant for restaurants that have left. Data is kept.' };
  return (
    <Section title="Status">
      <div className="mb-4">Now: <Status s={t.status} /></div>
      {(['active', 'suspended', 'deactivated'] as const).map((s) => (
        <div key={s} className="flex items-center justify-between gap-4 py-3 border-b border-b-line2">
          <div><div className="font-semibold capitalize">{s}</div><div className="text-muted text-[13px]">{info[s]}</div></div>
          <button className={s === 'active' ? btn : btnDanger} disabled={t.status === s || set.isPending} onClick={() => setAsk(s)} {...writeProps()}>{t.status === s ? 'Current' : s === 'active' ? 'Activate' : s === 'suspended' ? 'Suspend' : 'Deactivate'}</button>
        </div>
      ))}
      {ask && <Confirm title={`${ask === 'active' ? 'Activate' : ask === 'suspended' ? 'Suspend' : 'Deactivate'} ${t.name}?`} text={info[ask]} action={ask === 'active' ? 'Activate' : ask === 'suspended' ? 'Suspend' : 'Deactivate'} danger={ask !== 'active'} onYes={() => set.mutate(ask)} onClose={() => setAsk(null)} />}
    </Section>
  );
}

function UsersTab({ t }: { t: any }) {
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['users', t.id], queryFn: () => api(`/tenants/${t.id}/users`) });
  const [form, setForm] = useState({ name: '', email: '', phone: '', role: 'manager' });
  const [secret, setSecret] = useState<{ who: string; email: string; password: string } | null>(null);
  const [err, setErr] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['users', t.id] });
  const create = useMutation({
    mutationFn: () => api(`/tenants/${t.id}/users`, { body: form }),
    onSuccess: (r) => { setSecret({ who: r.user.name, email: r.user.email, password: r.tempPassword }); setForm({ name: '', email: '', phone: '', role: 'manager' }); setErr(''); refresh(); },
    onError: (e) => setErr((e as Error).message),
  });
  const reset = useMutation({ mutationFn: (u: any) => api(`/tenants/${t.id}/users/${u.id}/reset-password`, { method: 'POST', body: {} }).then((r) => ({ r, u })), onSuccess: ({ r, u }) => setSecret({ who: u.name, email: u.email, password: r.tempPassword }) });
  const active = useMutation({ mutationFn: ({ u, on }: { u: any; on: boolean }) => api(`/tenants/${t.id}/users/${u.id}`, { method: 'PATCH', body: { active: on } }), onSuccess: refresh });
  const rows: any[] = users.data?.users ?? [];
  return (
    <>
      {secret && (
        <div className="rounded-[12px] border border-green p-4 mb-6 [animation:pop_var(--t-base)_var(--ease)]">
          <div className="text-green font-semibold">Temporary password for {secret.who}</div>
          <div className="font-mono text-[16px] mt-1 break-all">{secret.password}</div><div className="text-dim text-[12.5px]">Sign in with {secret.email}. Shown only now.</div>
          <div className="flex gap-2 mt-3"><CopyButton text={`Email: ${secret.email}\nTemporary password: ${secret.password}`} className={btn} /><button className={btnGhost} onClick={() => setSecret(null)}>Done</button></div>
        </div>
      )}
      <Section title="Users">
        {users.isLoading ? <Empty text="Loading…" /> : rows.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-3 py-3 border-b border-b-line2 stagger flex-wrap">
            <div className="min-w-0"><span className={'font-semibold ' + (u.active ? '' : 'text-dim line-through')}>{u.name}</span> <span className="text-muted capitalize">· {u.role}</span><div className="text-dim text-[12.5px]">{u.email ?? u.phone}</div></div>
            <div className="flex gap-2">
              {['owner', 'manager', 'admin'].includes(u.role) && <button className={btnGhost + ' !h-9'} disabled={reset.isPending} onClick={() => reset.mutate(u)} {...writeProps()}>Reset password</button>}
              <button className={btnGhost + ' !h-9'} onClick={() => active.mutate({ u, on: !u.active })} {...writeProps()}>{u.active ? 'Disable' : 'Enable'}</button>
            </div>
          </div>
        ))}
      </Section>
      <Section title="Add a user">
        <form className="grid grid-cols-2 gap-3 phone:grid-cols-1" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <label className={label}>Name<input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} /></label>
          <label className={label}>Role<select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="owner">Owner</option><option value="manager">Manager</option><option value="admin">Admin</option></select></label>
          <label className={label}>Email<input className={input} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label className={label}>Phone<input className={input} type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required minLength={8} /></label>
          <div className="col-span-2 phone:col-span-1 flex"><DemoFill onFill={() => setForm({ ...form, ...demoUser() })} /></div>
          {err && <div className="text-red text-[13.5px] col-span-2" role="alert">{err}</div>}
          <button className={btn + ' self-start'} disabled={create.isPending} {...writeProps()}>{create.isPending ? 'Adding…' : 'Add user'}</button>
        </form>
      </Section>
    </>
  );
}

function DnsTab({ t, done }: { t: any; done: () => void }) {
  const [msg, setMsg] = useState('');
  const retry = useMutation({
    mutationFn: () => api(`/tenants/${t.id}/dns/retry`, { method: 'POST', body: {} }),
    onSuccess: (r) => { setMsg(r.dns === 'created' ? 'DNS record is in place.' : r.dns === 'skipped' ? 'Skipped: DNS is not configured in this environment (development).' : `Failed: ${r.error}`); done(); },
    onError: (e) => setMsg((e as Error).message),
  });
  return (
    <Section title="Address & DNS">
      {[['Address', t.url], ['Restaurant code', t.slug]].map(([k, v]) => <div key={k} className="flex justify-between py-2.5 border-b border-b-line2"><span className="text-muted">{k}</span><span className="break-all text-right">{v}</span></div>)}
      <div className="flex items-center justify-between py-3 border-b border-b-line2"><span className="text-muted">DNS record</span><Status s={t.dns === 'active' ? 'created' : 'missing'} /></div>
      <div className="flex gap-2 mt-4 flex-wrap"><CopyButton text={t.url} label="Copy address" />{t.dns !== 'active' && <button className={btn} disabled={retry.isPending} onClick={() => retry.mutate()} {...writeProps()}>{retry.isPending ? 'Trying…' : 'Retry DNS'}</button>}</div>
      {msg && <div className="text-muted mt-3" role="status">{msg}</div>}
    </Section>
  );
}
