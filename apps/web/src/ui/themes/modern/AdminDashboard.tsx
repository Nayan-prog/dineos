import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { canSeeMoney, dashboardView, money, timeAgo, todayLabel, useActivityLog, useDashboard, useTables, useTick } from '@dineos/core';
import { Loading, TABLE_STATE, useMe } from '../../../ui';
import BaseDashboard from '../../base/AdminDashboard';
import { useIsMobile } from '../../../ui';

const RANGES: [1 | 7 | 28, string][] = [[1, 'Today'], [7, '7 days'], [28, '28 days']];

/** Modern dashboard: big number cards first, then alerts, kitchen load per station and table states. Phones keep the base dashboard. */
export default function ModernDashboard() {
  const mobile = useIsMobile();
  return mobile ? <BaseDashboard /> : <Cards />;
}

function Cards() {
  const me = useMe();
  useTick();
  const [days, setDays] = useState<1 | 7 | 28>(1);
  const d = useDashboard(days);
  const tables = useTables();
  const log = useActivityLog();
  if (!d.data) return <Loading />;
  const v = dashboardView(d.data);
  const showMoney = v.hasMoney && canSeeMoney(me.role);
  const cards = v.kpis.filter((k) => !k.money || showMoney);
  const stageColor: Record<string, string> = { waiting: 'var(--color-muted)', cooking: 'var(--color-amber)', ready: 'var(--color-green)', served: 'var(--color-accent)' };
  return (
    <>
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-brand font-bold text-[34px] leading-tight m-0">Good to see you, {me.name.split(' ')[0]}</h1>
          <div className="text-muted mt-1">{todayLabel()}</div>
        </div>
        <div className="flex gap-1 p-1 rounded-full bg-chip">
          {RANGES.map(([n, label]) => (
            <button key={n} onClick={() => setDays(n)} className={'h-9 px-4 rounded-full border-0 font-medium ' + (days === n ? 'bg-brand text-brand-fg' : 'bg-transparent text-muted')}>{label}</button>
          ))}
        </div>
      </div>

      {d.data.managerAlerts > 0 && (
        <Link to="/admin/shifts" className="rounded-brand-16 border border-amber px-5 py-3.5 text-amber font-semibold">
          {d.data.managerAlerts} alert{d.data.managerAlerts > 1 ? 's' : ''} nobody answered. Check the floor.
        </Link>
      )}

      <section aria-label="Key numbers" className="grid grid-cols-4 gap-5 [@media(max-width:1100px)]:grid-cols-2">
        {cards.map((k, i) => (
          <div key={k.label} className={'rounded-brand-20 p-6 min-h-40 flex flex-col justify-between stagger ' + (i === 0 ? 'bg-brand text-brand-fg' : 'bg-card border border-line2')}>
            <div className={'text-[13.5px] font-semibold ' + (i === 0 ? 'opacity-80' : 'text-muted')}>{k.label}</div>
            <div className="font-brand font-bold text-[44px] leading-none tracking-tight">{k.money ? money(k.value as number) : k.value}</div>
          </div>
        ))}
      </section>

      <section aria-label="Dish pipeline" className="rounded-brand-20 bg-card border border-line2 p-6">
        <div className="flex items-baseline justify-between mb-4"><h2 className="font-brand font-bold text-[18px] m-0">Dish pipeline</h2><span className="text-muted">{v.pServed} of {v.pTotal} dishes completed · {v.pPercent}%</span></div>
        <div className="grid grid-cols-4 gap-4 [@media(max-width:900px)]:grid-cols-2">
          {v.stages.map((s) => (
            <div key={s.key} className="rounded-brand-16 bg-chip p-4">
              <div className="font-brand font-bold text-[32px] leading-none" style={{ color: stageColor[s.key] }}>{s.n}</div>
              <div className="text-muted text-[13px] mt-1.5">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-[1.2fr_1fr] gap-5 [@media(max-width:1100px)]:grid-cols-1">
        <section aria-label="Kitchen load" className="rounded-brand-20 bg-card border border-line2 p-6">
          <div className="flex items-baseline justify-between mb-3"><h2 className="font-brand font-bold text-[18px] m-0">Kitchen load</h2><Link to="/admin/kitchen" className="text-accent font-semibold text-[13.5px]">Open display</Link></div>
          {d.data.stations.map((st) => (
            <div key={st.id} className="flex items-center gap-4 py-3 border-b border-line last:border-b-0">
              <div className="w-32 flex-none"><div className="font-semibold">{st.name}</div><div className="text-dim text-[12.5px]">{st.chefsOnDuty} of {st.chefsTotal} chefs</div></div>
              <div className="flex-1 min-w-0 flex gap-2 text-[13px]">
                <span className="rounded-full bg-chip px-3 py-1 text-muted">{st.waiting} waiting</span>
                <span className="rounded-full bg-chip px-3 py-1 text-amber">{st.cooking} cooking</span>
                <span className="rounded-full bg-chip px-3 py-1 text-green">{st.ready} ready</span>
              </div>
              <div className="text-dim text-[12.5px] w-24 text-right flex-none">{st.waiting + st.cooking > 0 ? `oldest ${st.oldestWaitMin} min` : 'quiet'}</div>
            </div>
          ))}
          {d.data.stations.length === 0 && <div className="text-dim py-6 text-center">No stations yet</div>}
        </section>

        <section aria-label="Alerts and activity" className="rounded-brand-20 bg-card border border-line2 p-6">
          <h2 className="font-brand font-bold text-[18px] m-0 mb-3">Latest activity</h2>
          {(log.data ?? []).slice(0, 7).map((x) => (
            <div key={x.id} className="flex items-center gap-3 py-2.5 border-b border-line last:border-b-0"><span className="flex-1 min-w-0">{x.text}</span><span className="text-dim text-[12px] whitespace-nowrap">{timeAgo(x.createdAt)}</span></div>
          ))}
          {(log.data ?? []).length === 0 && <div className="text-dim py-6 text-center">Nothing yet today</div>}
        </section>
      </div>

      <section aria-label="Floor" className="rounded-brand-20 bg-card border border-line2 p-6">
        <h2 className="font-brand font-bold text-[18px] m-0 mb-4">Floor</h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2.5">
          {tables.data?.tables.map((t) => {
            const [label, color] = TABLE_STATE[t.state];
            return (
              <Link key={t.id} to="/admin/tables/$id" params={{ id: String(t.id) }} aria-label={`${t.code} ${label}`} className="h-14 rounded-brand-12 bg-chip flex items-center justify-center font-semibold border-2" style={{ borderColor: color }}>{t.code}</Link>
            );
          })}
        </div>
        <div className="text-dim text-[12.5px] flex items-center gap-4 flex-wrap mt-4">
          {Object.values(TABLE_STATE).map(([l, c]) => <span key={l} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: c }} />{l}</span>)}
        </div>
      </section>
    </>
  );
}
