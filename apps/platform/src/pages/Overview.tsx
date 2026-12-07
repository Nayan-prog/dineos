import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { REQUEST_STATUSES } from '@dineos/shared';
import { api } from '../api';
import { ago, day, Empty, PageHead, Section, Status } from '../ui';

const Stat = ({ n, label, children }: { n: number | string; label: string; children?: React.ReactNode }) => (
  <div className="py-4 border-b border-b-line2 stagger"><div className="text-[30px] font-bold leading-none">{n}</div><div className="text-muted mt-1.5">{label}</div>{children}</div>
);

export default function Overview() {
  const q = useQuery({ queryKey: ['overview'], queryFn: () => api('/overview'), refetchInterval: 30000 });
  const o = q.data;
  if (!o) return <><PageHead title="Overview" /><Empty text={q.isError ? 'Could not load' : 'Loading…'} /></>;
  const open = REQUEST_STATUSES.filter((s) => s !== 'live' && s !== 'rejected').reduce((n, s) => n + o.requests[s], 0);
  return (
    <>
      <PageHead title="Overview" sub="Applications, restaurants and today's activity" />
      {o.suspicious?.length > 0 && (
        <div role="alert" className="mb-6 rounded-[12px] border border-red p-4 text-red [animation:pop_var(--t-base)_var(--ease)]">
          <div className="font-semibold">Suspicious sign-in activity in the last 24 hours</div>
          <div className="text-[13px] mt-1">10 or more wrong passwords within an hour. Sign-in for these emails is slowed down, not blocked.</div>
          <ul className="m-0 mt-2 pl-5">{o.suspicious.map((e: any) => <li key={e.id}>{e.meta?.email ?? 'unknown email'} <span className="opacity-70">· {ago(e.createdAt)}</span></li>)}</ul>
        </div>
      )}
      <div className="grid grid-cols-4 gap-x-8 phone:grid-cols-2">
        <Stat n={o.restaurants.active} label="Active restaurants" />
        <Stat n={o.restaurants.suspended + o.restaurants.deactivated} label="Suspended or deactivated" />
        <Stat n={o.ordersToday} label="Orders today (all restaurants)" />
        <Stat n={open} label="Open applications" />
      </div>
      <Section title="Requests by status" right={<Link to="/requests" className="text-blue font-semibold">Open pipeline →</Link>}>
        <div className="grid grid-cols-6 gap-4 phone:grid-cols-2">
          {REQUEST_STATUSES.map((s) => (
            <Link key={s} to="/requests" search={{ status: s }} className="py-3 border-b border-b-line2 hover:border-b-edge [transition:border-color_var(--t-base)_var(--ease)]">
              <div className="text-[24px] font-bold">{o.requests[s]}</div><Status s={s} />
            </Link>
          ))}
        </div>
      </Section>
      <Section title="Follow-ups due today or overdue">
        {o.followUpsDue.length === 0 ? <Empty text="Nothing due. Nice." /> : o.followUpsDue.map((r: any) => (
          <Link key={r.id} to="/requests/$id" params={{ id: String(r.id) }} className="flex items-center justify-between py-3 border-b border-b-line2 stagger gap-4">
            <span><b>{r.restaurantName}</b> <span className="text-muted">· {r.ownerName} · {r.phone}</span></span>
            <span className="flex gap-4 items-center whitespace-nowrap"><Status s={r.status} /><span className="text-amber">{day(r.followUpAt)}</span></span>
          </Link>
        ))}
      </Section>
    </>
  );
}
