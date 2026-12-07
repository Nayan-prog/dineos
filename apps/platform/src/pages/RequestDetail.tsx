import { useState } from 'react';
import { DemoFill, demoNote, demoSlug, writeProps } from '../demo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { PLANS, REQUEST_STATUSES, TEMPLATES, type Plan, type RequestStatus, type TemplateName } from '@dineos/shared';
import { api } from '../api';
import { ago, btn, CopyButton, day, Empty, input, label, PageHead, Section, Status } from '../ui';

type Created = { restaurant: { id: number; name: string; slug: string }; url: string; ownerEmail: string; ownerName: string; ownerPhone: string; tempPassword: string; dns: string; dnsError?: string };

const TEMPLATE_LABEL: Record<TemplateName, string> = { restaurant: 'Restaurant · 2 areas, 3 stations, 10 tables', cafe: 'Cafe · 1 area, 2 stations, 6 tables', 'cloud-kitchen': 'Cloud kitchen · no tables, 2 stations' };
const PLAN_LABEL: Record<Plan, string> = { full: 'Full · everything', basic: 'Basic · QR, kitchen, alerts, billing', cafe: 'Cafe · QR, alerts, billing' };

/** wa.me link with a ready message. Indian 10-digit numbers get 91 in front. */
function whatsapp(c: Created) {
  let n = c.ownerPhone.replace(/\D/g, '').replace(/^0+/, '');
  if (n.length === 10) n = '91' + n;
  const text = `Hi ${c.ownerName}, your DineOS restaurant "${c.restaurant.name}" is ready.\n\nAddress: ${c.url}\nEmail: ${c.ownerEmail}\nTemporary password: ${c.tempPassword}\n\nPlease sign in and change your password.`;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
const shareText = (c: Created) => `Address: ${c.url}\nEmail: ${c.ownerEmail}\nTemporary password: ${c.tempPassword}`;

export default function RequestDetail() {
  const { id } = useParams({ strict: false }) as { id: string };
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['request', id], queryFn: () => api(`/requests/${id}`) });
  const [note, setNote] = useState('');
  const [template, setTemplate] = useState<TemplateName>('restaurant');
  const [slug, setSlug] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [err, setErr] = useState('');
  const refresh = () => { qc.invalidateQueries({ queryKey: ['request', id] }); qc.invalidateQueries({ queryKey: ['requests'] }); qc.invalidateQueries({ queryKey: ['overview'] }); };
  const patch = useMutation({ mutationFn: (body: object) => api(`/requests/${id}`, { method: 'PATCH', body }), onSuccess: refresh });
  const addNote = useMutation({ mutationFn: () => api(`/requests/${id}/notes`, { body: { text: note } }), onSuccess: () => { setNote(''); refresh(); } });
  const create = useMutation({
    mutationFn: () => api<Created>(`/requests/${id}/create-restaurant`, { body: { template, ...(slug ? { slug } : {}) } }),
    onSuccess: (r) => { setCreated(r); setErr(''); refresh(); qc.invalidateQueries({ queryKey: ['tenants'] }); },
    onError: (e) => setErr((e as Error).message),
  });
  if (!q.data) return <Empty text={q.isError ? 'Request not found' : 'Loading…'} />;
  const { request: r, notes, restaurant, slug: slugInfo } = q.data as { request: any; notes: any[]; restaurant: any; slug: { available: boolean; reason: string | null } | null };
  const row = (k: string, v: string) => <div className="flex justify-between gap-4 py-2.5 border-b border-b-line2"><span className="text-muted">{k}</span><span className="text-right break-all">{v || '—'}</span></div>;

  return (
    <>
      <Link to="/requests" className="text-blue font-semibold">← Requests</Link>
      <PageHead title={r.restaurantName} sub={`Applied ${ago(r.createdAt)} · ${r.city || 'no city'}`} right={<span>{r.isDemo && <span className="mr-3 text-taupe text-[12px] font-semibold uppercase tracking-wide">Demo · removed after 24 h</span>}<Status s={r.status} /></span>} />
      <div className="grid grid-cols-[1fr_1fr] gap-10 phone:grid-cols-1 phone:gap-0">
        <div>
          <Section title="Applicant">
            {row('Owner', r.ownerName)}{row('Phone', r.phone)}{row('Email', r.email)}{row('City', r.city)}{row('Wanted address', r.wantedSlug)}
            {r.message && <div className="py-3 text-muted whitespace-pre-wrap">{r.message}</div>}
          </Section>
          <Section title="Pipeline">
            <div className="grid grid-cols-3 gap-3 phone:grid-cols-1">
              <label className={label}>Status<select className={input + ' capitalize'} value={r.status} onChange={(e) => patch.mutate({ status: e.target.value as RequestStatus })} {...writeProps()}>{REQUEST_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
              <label className={label}>Plan<select className={input} value={r.plan ?? ''} onChange={(e) => patch.mutate({ plan: e.target.value || null })} {...writeProps()}><option value="">Not chosen</option>{(Object.keys(PLANS) as Plan[]).map((p) => <option key={p} value={p}>{PLAN_LABEL[p]}</option>)}</select></label>
              <label className={label}>Follow-up date<input className={input} type="date" value={r.followUpAt ? new Date(r.followUpAt).toLocaleDateString('en-CA') : ''} onChange={(e) => patch.mutate({ followUpAt: e.target.value ? new Date(e.target.value + 'T09:00:00').toISOString() : null })} {...writeProps()} /></label>
            </div>
            {r.followUpAt && <div className="text-dim mt-2 text-[12.5px]">Follow up on {day(r.followUpAt)}</div>}
          </Section>
          <Section title="Notes">
            <form className="flex gap-2 mb-3" onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(); }}>
              <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note (called, sent demo…)" maxLength={2000} />
              <button className={btn} disabled={!note.trim() || addNote.isPending} {...writeProps()}>Add</button>
            </form>
            <div className="mb-3 -mt-1 flex"><DemoFill label="Fill a demo note" onFill={() => setNote(demoNote())} /></div>
            {notes.length === 0 ? <Empty text="No notes yet" /> : notes.map((n) => (
              <div key={n.id} className="py-3 border-b border-b-line2 stagger"><div className="whitespace-pre-wrap">{n.text}</div><div className="text-dim text-[12.5px] mt-1">{n.admin} · {ago(n.createdAt)}</div></div>
            ))}
          </Section>
        </div>

        <div>
          <Section title="Create restaurant">
            {created ? (
              <div className="rounded-[12px] border border-green p-5 [animation:pop_var(--t-base)_var(--ease)]">
                <div className="text-green font-semibold mb-3">{created.restaurant.name} is created</div>
                {[['Address', created.url], ['Owner email', created.ownerEmail], ['Temporary password', created.tempPassword]].map(([k, v]) => (
                  <div key={k} className="py-2 border-b border-b-line2"><div className="text-dim text-[12.5px]">{k}</div><div className={'break-all ' + (k === 'Temporary password' ? 'font-mono text-[16px]' : '')}>{v}</div></div>
                ))}
                <div className="text-amber text-[12.5px] mt-3">This password is shown only now. Copy or send it before you leave this page.</div>
                {created.dns !== 'created' && <div className="text-amber text-[12.5px] mt-1">DNS {created.dns === 'skipped' ? 'was skipped (development)' : `failed: ${created.dnsError}`}. Use "Retry DNS" on the restaurant's Address tab.</div>}
                <div className="flex gap-2 mt-4 flex-wrap">
                  <CopyButton text={shareText(created)} label="Copy" className={btn} />
                  <a className={btn + ' !bg-green !text-bg'} href={whatsapp(created)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
                  <Link to="/restaurants/$id" params={{ id: String(created.restaurant.id) }} className="h-10 px-5 inline-flex items-center text-blue font-semibold">Open restaurant →</Link>
                </div>
              </div>
            ) : restaurant ? (
              <div className="py-3">
                <div>A restaurant exists for this request: <Link to="/restaurants/$id" params={{ id: String(restaurant.id) }} className="text-blue font-semibold">{restaurant.name} ({restaurant.slug})</Link></div>
                <div className="text-dim text-[12.5px] mt-1">{restaurant.url}</div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <label className={label}>Template<select className={input} value={template} onChange={(e) => setTemplate(e.target.value as TemplateName)}>{TEMPLATES.map((t) => <option key={t} value={t}>{TEMPLATE_LABEL[t]}</option>)}</select></label>
                <label className={label}>Address (before -dineos)<input className={input} value={slug ?? r.wantedSlug} onChange={(e) => setSlug(e.target.value.toLowerCase())} maxLength={30} /></label>
                <DemoFill onFill={() => { setTemplate(TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)]); setSlug(demoSlug(r.restaurantName)); setErr(''); }} />
                {slugInfo && !slugInfo.available && slug === null && <div className="text-red text-[13px]">The wanted address is {slugInfo.reason}. Change it above.</div>}
                <div className="text-dim text-[12.5px]">Plan: <b className="text-fg">{r.plan ?? 'full'}</b> (set it in Pipeline). The owner gets {r.email} with a temporary password.</div>
                {err && <div className="text-red text-[13.5px]" role="alert">{err}</div>}
                <button className={btn + ' self-start'} disabled={create.isPending || r.status === 'rejected'} onClick={() => create.mutate()} {...writeProps()}>{create.isPending ? 'Creating…' : 'Create restaurant'}</button>
                {r.status === 'rejected' && <div className="text-dim text-[12.5px]">Move the request out of "rejected" first.</div>}
              </div>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
