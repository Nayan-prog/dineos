import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { api } from '../api';
import { ago, Empty, PageHead, Status } from '../ui';

export default function Restaurants() {
  const q = useQuery({ queryKey: ['tenants'], queryFn: () => api('/tenants'), refetchInterval: 30000 });
  const rows: any[] = q.data?.tenants ?? [];
  return (
    <>
      <PageHead title="Restaurants" sub={`${rows.length} on the platform`} />
      {!q.data ? <Empty text="Loading…" /> : (
        <div className="overflow-x-auto"><table className="w-full border-collapse text-left">
          <thead><tr className="text-dim text-[12.5px]">{['Restaurant', 'Status', 'Plan', 'Orders today', 'Staff on duty', 'Last activity', 'DNS'].map((h) => <th key={h} className="font-medium py-2 pr-4 border-b border-b-line2 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{rows.map((t) => (
            <tr key={t.id} className="border-b border-b-line2 stagger">
              <td className="py-3 pr-4"><Link to="/restaurants/$id" params={{ id: String(t.id) }} className="font-semibold">{t.name}</Link><div className="text-dim text-[12.5px]">{t.slug}-dineos</div></td>
              <td className="pr-4"><Status s={t.status} /></td><td className="pr-4 capitalize">{t.plan}</td>
              <td className="pr-4">{t.usage.ordersToday}<span className="text-dim"> · {t.usage.orders7d} in 7 d</span></td>
              <td className="pr-4">{t.usage.staffOnDuty}</td><td className="pr-4 text-muted whitespace-nowrap">{ago(t.usage.lastActivity)}</td>
              <td><Status s={t.dns === 'active' ? 'created' : 'missing'} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
