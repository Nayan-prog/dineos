import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { ago, Empty, input, PageHead } from '../ui';

const label = (a: string) => a.replace('.', ' · ');

/** Platform audit entries (all, or one restaurant's) */
export function AuditList({ restaurantId }: { restaurantId?: number }) {
  const [action, setAction] = useState('');
  const q = useQuery({ queryKey: ['audit', restaurantId ?? 'all', action], queryFn: () => api(`/audit?limit=200${restaurantId ? `&restaurantId=${restaurantId}` : ''}${action ? `&action=${encodeURIComponent(action)}` : ''}`) });
  const rows: any[] = q.data?.entries ?? [];
  return (
    <>
      <div className="mb-4"><select className={input + ' !w-[220px] !h-9'} value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action">
        <option value="">All actions</option>{['login', 'request', 'restaurant', 'user'].map((a) => <option key={a} value={a}>{a}…</option>)}
      </select></div>
      {q.isLoading ? <Empty text="Loading…" /> : rows.length === 0 ? <Empty text="Nothing logged yet" /> : (
        <div className="overflow-x-auto"><table className="w-full border-collapse text-left">
          <thead><tr className="text-dim text-[12.5px]">{['When', 'Who', 'Action', 'Restaurant', 'Details'].map((h) => <th key={h} className="font-medium py-2 pr-4 border-b border-b-line2">{h}</th>)}</tr></thead>
          <tbody>{rows.map((e) => (
            <tr key={e.id} className="border-b border-b-line2 align-top">
              <td className="py-2.5 pr-4 text-muted whitespace-nowrap">{ago(e.createdAt)}</td><td className="pr-4">{e.admin ?? '—'}</td>
              <td className="pr-4 font-semibold whitespace-nowrap">{label(e.action)}</td><td className="pr-4 text-muted">{e.slug ?? (e.requestId ? `request #${e.requestId}` : '—')}</td>
              <td className="text-dim text-[12.5px] break-all">{Object.keys(e.meta ?? {}).length ? JSON.stringify(e.meta) : ''}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

export default function Audit() {
  return <><PageHead title="Audit log" sub="Everything done in the platform panel" /><AuditList /></>;
}
