import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Me } from '@dineos/core';

// ---------- icons (stroke icons from the design) ----------
const P: Record<string, string> = {
  dash: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  kitchen: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z',
  tables: 'M3 9h18M5 9v11M19 9v11M8 9V6h8v3',
  billing: 'M3 5h18v14H3zM3 10h18M7 15h4',
  menu: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M9 8h6',
  staff: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.3 3-5 7-5s7 1.7 7 5M17 11a2.5 2.5 0 1 0 0-5M18 15c2.5.3 4 1.6 4 4',
  analytics: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  settings: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4',
  shifts: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
  bell: 'M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 19a2 2 0 0 0 4 0',
  home: 'M3 11.5L12 4l9 7.5M5.5 10v9.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V10',
  pen: 'M4 20h4L19 9l-4-4L4 16z',
  plus: 'M12 5v14M5 12h14',
  check: 'M4 12l5 5L20 6',
  box: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-3.5 3.5-6 8-6s8 2.5 8 6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5',
  back: 'M19 12H5M11 6l-6 6 6 6',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11',
  phone: 'M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  clock: 'M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l2.5 1.5',
  x: 'M6 6l12 12M18 6L6 18',
  chev: 'M9 6l6 6-6 6',
  hamburger: 'M4 6h16M4 12h16M4 18h16',
  crown: 'M4 18h16M5 18l-1-10 5 4 3-6 3 6 5-4-1 10',
  shield: 'M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z',
  eye: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeoff: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 4l16 16',
};

/** True below 900px (phones and small tablets). Updates when the window is resized. */
const PHONE = '(max-width: 899px)';
export function useIsMobile() {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE).matches);
  useEffect(() => {
    const q = window.matchMedia(PHONE);
    const on = () => setM(q.matches);
    on(); q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return m;
}
export function Icon({ name, size = 20, sw = 1.75 }: { name: keyof typeof P | string; size?: number; sw?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name] ?? ''} /></svg>;
}

// ---------- toast ----------
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = (m: string) => { setMsg(m); clearTimeout(t.current); t.current = setTimeout(() => setMsg(null), 2800); };
  return <ToastCtx.Provider value={show}>{children}{msg && <div className="fixed left-1/2 bottom-6 [transform:translateX(-50%)] bg-fg text-bg py-3 px-4.5 rounded-[22px] font-semibold z-100 shadow-[0_10px_30px_rgba(0,0,0,.4)] narrow:bottom-24 [animation:toast-up_220ms_var(--ease)]" role="status">{msg}</div>}</ToastCtx.Provider>;
}

// ---------- who is signed in (provided by the layouts) ----------
/** Where each role lands after signing in */
export const homeFor = (role: string) => (role === 'waiter' ? '/staff/w' : role === 'chef' ? '/staff/c' : '/admin/dashboard');
/** The sign-in page for a role (managers use /admin/login, waiters and chefs /staff) */
export const loginFor = (role: string) => (role === 'waiter' || role === 'chef' ? '/staff' : '/admin/login');
export const MeCtx = createContext<Me | null>(null);
export const useMe = () => useContext(MeCtx)!;

export function Title({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="m-0 text-[30px] font-bold tracking-[-.4px] phone:text-[26px]">{title}</h1>{sub && <div className="text-muted text-[13.5px] mt-0.5">{sub}</div>}</div>{right}</div>;
}

export function Sec({ title, n, children, right }: { title: string; n?: ReactNode; children?: ReactNode; right?: ReactNode }) {
  return <section><h2 className="mt-0 mx-0 mb-3 font-brand text-[15px] font-bold text-muted flex items-center gap-2 [&_.n]:ml-auto [&_.n]:font-sans [&_.n]:font-semibold">{title}{n !== undefined && <span className="n">{n}</span>}{right && <span style={{ marginLeft: n === undefined ? 'auto' : 12 }}>{right}</span>}</h2>{children}</section>;
}

export function Stepper({ value, onChange, min = 1, max = 99, fmt }: { value: number; onChange: (v: number) => void; min?: number; max?: number; fmt?: (v: number) => string }) {
  return <span className="inline-flex items-center gap-0.5 [&_button]:w-8 [&_button]:h-8 [&_button]:rounded-brand-16 [&_button]:border [&_button]:border-edge [&_button]:bg-transparent [&_button]:text-[16px] [&_span]:min-w-10 [&_span]:text-center [&_span]:font-bold [&_button]:[transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] [&_button:active]:[transform:scale(.98)] stepper"><button type="button" aria-label="Less" onClick={() => onChange(Math.max(min, value - 1))}>−</button><span>{fmt ? fmt(value) : value}</span><button type="button" aria-label="More" onClick={() => onChange(Math.min(max, value + 1))}>+</button></span>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="fixed inset-0 bg-[rgba(0,0,0,.6)] flex items-center justify-center z-60 p-4 [animation:fade_var(--t-base)_var(--ease)] phone:items-end" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-[min(520px,_100%)] max-h-[92vh] overflow-auto bg-card border border-line2 rounded-brand-20 p-5.5 flex flex-col gap-4 [animation:pop_var(--t-base)_var(--ease)] phone:[animation:sheet-up_250ms_var(--ease)]" role="dialog" aria-label={title}>
        <div className="flex items-center gap-2.5"><h2 className="flex-1 min-w-0 m-0 text-[20px]">{title}</h2><button className="w-11 h-11 flex items-center justify-center border-0 bg-transparent relative rounded-[22px] [transition:transform_var(--t-fast)_var(--ease),_background-color_var(--t-base)_var(--ease),_color_var(--t-base)_var(--ease),_border-color_var(--t-base)_var(--ease),_box-shadow_var(--t-base)_var(--ease)] [&_.badge]:absolute [&_.badge]:top-2.75 [&_.badge]:right-3 [&_.badge]:w-2 [&_.badge]:h-2 [&_.badge]:rounded-[4px] [&_.badge]:bg-brand active:[transform:scale(.98)]" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

/** Status dot: colour fades; when `ready` (food ready / new alert) it pulses once. Remounts on change so the pulse replays. */
export function StatusDot({ color, ready }: { color: string; ready?: boolean }) {
  return <span key={String(!!ready)} className={(ready) ? "w-2 h-2 rounded-[4px] inline-block flex-none [transition:background-color_var(--t-base)_var(--ease)] [animation:pulse_500ms_var(--ease)_1]" : "w-2 h-2 rounded-[4px] inline-block flex-none [transition:background-color_var(--t-base)_var(--ease)]"} style={{ background: color }} />;
}

export const Loading = () => <div className="text-dim">Loading…</div>;

/** What shows while a screen file is on its way (Suspense fallback): quiet placeholder blocks in the restaurant's own colours, no text */
export function ScreenSkeleton() {
  const block = 'rounded-brand-12 bg-chip [animation:skeleton_1.2s_ease-in-out_infinite]';
  return (
    <div className="flex flex-col gap-4 p-1" role="status" aria-label="Loading">
      <div className={block + ' h-8 w-48'} />
      <div className={block + ' h-4 w-72 max-w-full'} />
      <div className="grid grid-cols-3 gap-3 phone:grid-cols-1 mt-3">{[0, 1, 2].map((i) => <div key={i} className={block + ' h-24'} />)}</div>
      <div className={block + ' h-40 mt-2'} />
    </div>
  );
}
export const ErrorText = ({ error }: { error: unknown }) => error ? <div className="text-red text-[13.5px]">{(error as Error).message}</div> : null;

export const STATUS_COLOR: Record<string, string> = { waiting: 'var(--color-muted)', cooking: 'var(--color-amber)', ready: 'var(--color-green)', served: 'var(--color-accent)', cancelled: 'var(--color-red)' };
export const TABLE_STATE: Record<string, [string, string]> = {
  free: ['Free', '#3a3a40'], seated: ['Seated', 'var(--color-accent)'], eating: ['Food on the way', 'var(--color-amber)'], ready: ['Food ready', 'var(--color-green)'], served: ['Eating', 'var(--color-taupe)'], billing: ['Bill asked', 'var(--color-red)'],
};
