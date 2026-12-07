import { usePublicDemoMode } from '@dineos/core';
import { A } from './main';

const FEATURES: [string, string, string][] = [
  ['01', 'QR ordering', 'Guests scan the table QR, sign in with their phone and order. No app to install.'],
  ['02', 'Kitchen queue', 'Every station gets its own queue, oldest first. Chefs claim dishes so nothing is cooked twice.'],
  ['03', 'Waiter alerts', 'Food ready, a call or a bill request reaches the table’s waiter, then the area, then the manager.'],
  ['04', 'Billing', 'Bills with tax, UPI, card or cash, closed from the waiter’s phone.'],
  ['05', 'Analytics', 'Sales, busiest hours and best dishes for the owner. Staff never see the money.'],
];

const QUEUE = [['Paneer Tikka', 'T5 · 2 min', 'Cooking', 'text-amber'], ['Butter Naan ×3', 'T11 · 3 min', 'Waiting', 'text-muted'], ['Dal Makhani ×2', 'T11 · 5 min', 'Cooking', 'text-amber'], ['Garlic Naan ×4', 'T3 · 5 min', 'Ready', 'text-green']];
const ALERTS = [['T3 · Food ready', '4 × Garlic Naan', 'Priya is on it', 'text-green'], ['T7 · Call', 'Water and extra plates', 'Waiting', 'text-amber'], ['T5 · Bill', '3 guests · UPI', 'Waiting', 'text-amber']];

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-brand-16 border border-edge bg-card p-5 stagger">
      <div className="flex items-center gap-1.5 mb-4"><i className="w-2.5 h-2.5 rounded-full bg-chip2" /><i className="w-2.5 h-2.5 rounded-full bg-chip2" /><i className="w-2.5 h-2.5 rounded-full bg-chip2" /><span className="ml-2 text-dim text-[12.5px]">{title}</span></div>
      {children}
    </div>
  );
}

const THEME_LABEL: Record<string, string> = { base: 'Base theme', modern: 'Modern theme', classic: 'Classic theme' };

/** "Try the live demo": only while the server's demo mode is on (DEMO_SLUGS); otherwise nothing is shown */
function LiveDemo() {
  const demo = usePublicDemoMode().data;
  if (!demo?.on || (!demo.restaurants.length && !demo.panel)) return null;
  const link = 'text-accent font-semibold text-[14px] whitespace-nowrap';
  const card = 'rounded-brand-16 border border-edge p-5 flex flex-col gap-3 stagger';
  return (
    <section className="max-w-[1080px] mx-auto px-8 py-12 phone:px-5">
      <h2 className="font-brand font-bold text-[26px] m-0">Try the live demo</h2>
      <p className="text-muted mt-2 mb-6">Real restaurants with sample menus, tables and orders. Every form has a “Fill with demo data” link, so you only press the button.</p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
        {demo.restaurants.map((d) => (
          <div key={d.slug} className={card}>
            <div>
              <a href={d.url} className="font-semibold text-[17px] text-fg">{d.name}</a>
              <div className="text-dim text-[13px] mt-0.5">{[d.city, THEME_LABEL[d.theme] ?? d.theme].filter(Boolean).join(' · ')}</div>
            </div>
            <div className="flex flex-col gap-1.5">
              <a className={link} href={d.url}>Website</a>
              <a className={link} href={d.url + '/admin/login'}>Owner, manager or admin sign-in</a>
              <a className={link} href={d.url + '/staff'}>Waiter or chef sign-in</a>
              {d.guestUrl && <a className={link} href={d.guestUrl}>Order as a guest at a table</a>}
            </div>
          </div>
        ))}
        {demo.panel && (
          <div className={card}>
            <div>
              <a href={demo.panel.url} className="font-semibold text-[17px] text-fg">Platform panel</a>
              <div className="text-dim text-[13px] mt-0.5">Our side · read-only demo account</div>
            </div>
            <div className="text-muted text-[13.5px]">Applications, restaurants, plans and the audit log, as the DineOS team sees them.</div>
            <a className={link} href={demo.panel.url + '/login'}>Open the panel</a>
          </div>
        )}
      </div>
    </section>
  );
}

export function Home() {
  return (
    <div>
      <section className="max-w-[1080px] mx-auto px-8 pt-24 pb-16 phone:px-5 phone:pt-14">
        <h1 className="font-brand font-bold text-[56px] leading-[1.08] tracking-[-1.2px] m-0 phone:text-[34px]">Run your restaurant<br /><span className="text-muted">from one screen.</span></h1>
        <p className="text-muted text-[18px] max-w-[560px] mt-6 phone:text-[16px]">DineOS connects the table, the kitchen and the floor. Orders go straight to the right station, waiters get the alerts, and you see the day as it happens.</p>
        <div className="flex gap-3 mt-9 flex-wrap">
          <A to="/apply" className="h-12 px-7 rounded-brand-24 bg-brand text-brand-fg font-semibold text-[15px] inline-flex items-center active:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]">Apply for your restaurant</A>
          <A to="/find" className="h-12 px-7 rounded-brand-24 border border-edge text-fg font-semibold text-[15px] inline-flex items-center active:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]">Find your restaurant</A>
        </div>
      </section>

      <section className="max-w-[1080px] mx-auto px-8 py-12 phone:px-5">
        <h2 className="font-brand font-bold text-[26px] m-0 mb-6">What DineOS does</h2>
        <div className="flex flex-col">
          {FEATURES.map(([n, t, d]) => (
            <div key={n} className="flex items-baseline gap-5 py-5 border-b border-b-line2 stagger last:border-b-0 phone:gap-3">
              <span className="text-dim font-bold w-7 shrink-0">{n}</span>
              <span className="font-semibold text-[17px] w-[180px] shrink-0 phone:w-[110px] phone:text-[15px]">{t}</span>
              <span className="text-muted">{d}</span>
            </div>
          ))}
        </div>
      </section>

      <LiveDemo />

      <section className="max-w-[1080px] mx-auto px-8 py-12 phone:px-5">
        <h2 className="font-brand font-bold text-[26px] m-0 mb-6">See it work</h2>
        <div className="grid grid-cols-2 gap-5 phone:grid-cols-1">
          <Panel title="Kitchen queue · Tandoor">
            {QUEUE.map(([a, b, c, col]) => (<div key={a} className="flex items-center justify-between py-3 border-b border-b-line2 last:border-b-0"><div><div className="font-medium">{a}</div><div className="text-dim text-[12.5px]">{b}</div></div><span className={'text-[12.5px] font-semibold ' + col}>{c}</span></div>))}
          </Panel>
          <Panel title="Waiter alerts · Main hall">
            {ALERTS.map(([a, b, c, col]) => (<div key={a} className="flex items-center justify-between py-3 border-b border-b-line2 last:border-b-0"><div><div className="font-medium">{a}</div><div className="text-dim text-[12.5px]">{b}</div></div><span className={'text-[12.5px] font-semibold ' + col}>{c}</span></div>))}
          </Panel>
        </div>
      </section>

      <section className="max-w-[1080px] mx-auto px-8 py-16 text-center phone:px-5">
        <h2 className="font-brand font-bold text-[32px] m-0 phone:text-[26px]">Ready to set up your restaurant?</h2>
        <p className="text-muted mt-3">Tell us about it and we will contact you within 24 hours.</p>
        <A to="/apply" className="mt-7 h-12 px-8 rounded-brand-24 bg-brand text-brand-fg font-semibold text-[15px] inline-flex items-center active:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]">Apply for your restaurant</A>
      </section>
    </div>
  );
}
