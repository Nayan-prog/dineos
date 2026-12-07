import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { session } from './api';
import { isViewer, READ_ONLY, writeProps } from './demo';

export const input = 'w-full h-11 px-3.5 rounded-[12px] border border-edge bg-chip text-fg [outline:0] focus:border-blue';
export const label = 'flex flex-col gap-1.5 text-[13px] text-muted';
export const btn = 'h-10 px-5 rounded-[20px] border-0 bg-blue2 text-[#fff] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:enabled:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease)]';
export const btnGhost = 'h-10 px-5 rounded-[20px] border border-edge bg-transparent text-fg font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:enabled:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease)] hover:enabled:bg-chip';
export const btnDanger = 'h-10 px-5 rounded-[20px] border border-red bg-transparent text-red font-semibold inline-flex items-center justify-center whitespace-nowrap active:enabled:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]';

/** Text colour per status (no background, as in the app) */
export const STATUS_COLOR: Record<string, string> = {
  applied: 'text-blue', contacted: 'text-taupe', planning: 'text-amber', building: 'text-blue', live: 'text-green', rejected: 'text-red',
  active: 'text-green', suspended: 'text-amber', deactivated: 'text-red', created: 'text-green', missing: 'text-amber',
};
export const Status = ({ s }: { s: string }) => <span className={'font-semibold capitalize ' + (STATUS_COLOR[s] ?? 'text-muted')}>{s}</span>;

export function ago(iso: string | null | undefined) {
  if (!iso) return '—';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
export const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const isDue = (iso: string | null | undefined) => !!iso && new Date(iso).getTime() < new Date().setHours(23, 59, 59, 999);

const NAV: [to: '/' | '/requests' | '/restaurants' | '/audit', label: string][] = [['/', 'Overview'], ['/requests', 'Requests'], ['/restaurants', 'Restaurants'], ['/audit', 'Audit log']];

export function Shell() {
  const nav = useNavigate();
  const s = session.get();
  useEffect(() => { if (!s) nav({ to: '/login' }); }, [s, nav]);
  if (!s) return null;
  const link = 'px-3 py-2.5 rounded-[10px] text-muted hover:text-fg [transition:color_var(--t-base)_var(--ease)] phone:whitespace-nowrap';
  return (
    <div className="min-h-screen grid grid-cols-[220px_1fr] phone:grid-cols-1">
      <aside className="border-r border-r-line2 p-5 flex flex-col gap-6 sticky top-0 h-screen phone:static phone:h-auto phone:border-r-0 phone:border-b phone:border-b-line2 phone:p-3 phone:gap-2">
        <div className="flex items-center justify-between"><span className="font-brand font-bold text-[22px]">DineOS</span><span className="text-dim text-[12px] uppercase tracking-wide">Platform</span></div>
        <nav className="flex flex-col gap-1 flex-1 phone:flex-row phone:overflow-x-auto phone:flex-none">
          {NAV.map(([to, t]) => <Link key={to} to={to} className={link} activeOptions={{ exact: to === '/' }} activeProps={{ className: link + ' text-fg! bg-chip' }}>{t}</Link>)}
        </nav>
        <div className="text-[12.5px] text-dim phone:hidden">
          <div className="truncate">{s.admin.name}</div><div className="truncate">{s.admin.email}</div>
          <button className="mt-2 border-0 bg-transparent p-0 text-blue font-semibold" onClick={() => { session.clear(); nav({ to: '/login' }); }}>Sign out</button>
        </div>
      </aside>
      <main className="p-8 phone:p-4 min-w-0 [animation:page-in_var(--t-base)_var(--ease)]">
        {isViewer() && <div className="mb-6 pb-3 border-b border-b-line2 text-[13.5px] text-amber" role="status">Demo account · read-only. You can open everything and fill forms; saving is switched off ({READ_ONLY.toLowerCase()}).</div>}
        <Outlet />
      </main>
    </div>
  );
}

export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
      <div><h1 className="font-brand font-bold text-[28px] m-0 phone:text-[24px]">{title}</h1>{sub && <div className="text-muted mt-1">{sub}</div>}</div>
      {right}
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(0,0,0,.6)] [animation:fade_var(--t-base)_var(--ease)]" onClick={onClose}>
      <div className="w-[min(480px,100%)] rounded-[16px] border border-edge bg-card p-6 [animation:pop_var(--t-base)_var(--ease)]" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <h2 className="font-brand font-bold text-[20px] m-0 mb-3">{title}</h2>{children}
      </div>
    </div>
  );
}

/** "Are you sure?" dialog for risky actions */
export function Confirm({ title, text, action, danger, onYes, onClose }: { title: string; text: string; action: string; danger?: boolean; onYes: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-muted m-0 mb-5">{text}</p>
      <div className="flex justify-end gap-2"><button className={btnGhost} onClick={onClose}>Cancel</button><button className={danger ? btnDanger : btn} onClick={() => { onYes(); onClose(); }} {...writeProps()}>{action}</button></div>
    </Modal>
  );
}

/** Copy button that says "Copied" for a moment */
export function CopyButton({ text, label = 'Copy', className = btnGhost }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className={className} onClick={async () => { try { await navigator.clipboard.writeText(text); } catch { /* clipboard blocked */ } setDone(true); setTimeout(() => setDone(false), 1500); }}>{done ? 'Copied' : label}</button>;
}

export const Empty = ({ text }: { text: string }) => <div className="text-dim py-10 text-center">{text}</div>;
export const Section = ({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) => (
  <section className="mb-8"><div className="flex items-center justify-between border-b border-b-line2 pb-2 mb-3"><h2 className="font-brand font-bold text-[18px] m-0">{title}</h2>{right}</div>{children}</section>
);
