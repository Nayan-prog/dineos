import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import { REQUEST_STATUSES, type RequestStatus } from '@dineos/shared';
import { api } from '../api';
import { isViewer, writeProps } from '../demo';
import { ago, Empty, input, isDue, PageHead, Status, STATUS_COLOR, btnGhost } from '../ui';

type Req = { isDemo: boolean; id: number; restaurantName: string; ownerName: string; phone: string; email: string; city: string; wantedSlug: string; status: RequestStatus; plan: string | null; followUpAt: string | null; createdAt: string; restaurantId: number | null };

const VIEW = 'dineos.platform.view';
const HIDE_DEMO = 'dineos.platform.hideDemo';
const readHide = () => { try { return localStorage.getItem(HIDE_DEMO) === '1'; } catch { return false; } };
/** applications sent with demo data (removed after 24 h) */
const DemoBadge = ({ r }: { r: Req }) => (r.isDemo ? <span className="ml-1.5 text-taupe text-[11.5px] font-semibold uppercase tracking-wide">Demo</span> : null);
const readView = (): 'board' | 'list' => { try { return localStorage.getItem(VIEW) === 'list' ? 'list' : 'board'; } catch { return 'board'; } };

export default function Requests() {
  const qc = useQueryClient();
  const { status: statusFilter } = useSearch({ strict: false }) as { status?: RequestStatus };
  const [view, setView] = useState<'board' | 'list'>(readView);
  const [q, setQ] = useState('');
  const [hideDemo, setHideDemo] = useState(readHide);
  const toggleHide = () => { const v = !hideDemo; setHideDemo(v); try { localStorage.setItem(HIDE_DEMO, v ? '1' : '0'); } catch { /* private mode */ } };
  const ro = isViewer();
  const [over, setOver] = useState<RequestStatus | null>(null);
  const list = useQuery({ queryKey: ['requests', q], queryFn: () => api<{ requests: Req[] }>('/requests' + (q ? `?q=${encodeURIComponent(q)}` : '')), placeholderData: (p) => p });
  const move = useMutation({
    mutationFn: ({ id, status }: { id: number; status: RequestStatus }) => api(`/requests/${id}`, { method: 'PATCH', body: { status } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['requests'] }); qc.invalidateQueries({ queryKey: ['overview'] }); },
  });
  const all = (list.data?.requests ?? []).filter((r) => !hideDemo || !r.isDemo);
  const demoCount = (list.data?.requests ?? []).filter((r) => r.isDemo).length;
  const shown = statusFilter ? all.filter((r) => r.status === statusFilter) : all;
  const setV = (v: 'board' | 'list') => { setView(v); try { localStorage.setItem(VIEW, v); } catch { /* private mode */ } };
  const tab = (on: boolean) => 'h-9 px-4 rounded-[18px] border font-medium ' + (on ? 'bg-fg text-bg border-fg' : 'border-edge text-muted bg-transparent');

  const StatusSelect = ({ r }: { r: Req }) => (
    <select aria-label="Move to" className="h-8 rounded-[8px] border border-edge bg-chip text-[12.5px] px-1.5 capitalize" value={r.status} onClick={(e) => e.stopPropagation()} onChange={(e) => move.mutate({ id: r.id, status: e.target.value as RequestStatus })} {...writeProps()}>
      {REQUEST_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  );

  return (
    <>
      <PageHead title="Requests" sub={statusFilter ? `Showing ${statusFilter} only` : 'Restaurants that applied, from first contact to live'}
        right={<div className="flex gap-2 items-center flex-wrap">
          <input className={input + ' !w-[220px] !h-9'} placeholder="Search name, phone, email…" value={q} onChange={(e) => setQ(e.target.value)} />
          {demoCount > 0 && <button className={tab(hideDemo)} onClick={toggleHide} aria-pressed={hideDemo}>Hide demo ({demoCount})</button>}
          <button className={tab(view === 'board')} onClick={() => setV('board')}>Board</button><button className={tab(view === 'list')} onClick={() => setV('list')}>List</button>
          {statusFilter && <Link to="/requests" className={btnGhost + ' !h-9'}>Clear filter</Link>}
        </div>} />
      {list.isLoading ? <Empty text="Loading…" /> : view === 'board' ? (
        <div className="grid grid-cols-[repeat(6,minmax(210px,1fr))] gap-4 overflow-x-auto pb-4">
          {REQUEST_STATUSES.filter((s) => !statusFilter || s === statusFilter).map((s) => {
            const col = shown.filter((r) => r.status === s);
            return (
              <div key={s} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); const id = Number(e.dataTransfer.getData('text/plain')); const r = all.find((x) => x.id === id); if (r && r.status !== s && !ro) move.mutate({ id, status: s }); }}
                className={'rounded-[12px] border p-2.5 min-h-[160px] [transition:border-color_var(--t-base)_var(--ease)] ' + (over === s ? 'border-blue' : 'border-line2')}>
                <div className="flex items-center justify-between px-1 pb-2 mb-1 border-b border-b-line2"><Status s={s} /><span className="text-dim">{col.length}</span></div>
                <div className="flex flex-col gap-2">
                  {col.map((r) => (
                    <div key={r.id} draggable={!ro} title={ro ? 'Demo account is read-only' : undefined} onDragStart={(e) => e.dataTransfer.setData('text/plain', String(r.id))} className="rounded-[10px] border border-edge bg-card p-3 cursor-grab stagger">
                      <Link to="/requests/$id" params={{ id: String(r.id) }} className="font-semibold block leading-snug">{r.restaurantName}</Link><DemoBadge r={r} />
                      <div className="text-muted text-[12.5px] mt-0.5">{r.ownerName}{r.city ? ` · ${r.city}` : ''}</div>
                      <div className="text-dim text-[12px] mt-1">{ago(r.createdAt)}{r.followUpAt && <span className={isDue(r.followUpAt) ? ' text-amber' : ''}> · follow up {new Date(r.followUpAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>}</div>
                      <div className="mt-2"><StatusSelect r={r} /></div>
                    </div>
                  ))}
                  {col.length === 0 && <div className="text-dim text-[12.5px] text-center py-4">Empty</div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : shown.length === 0 ? <Empty text="No requests found" /> : (
        <div className="overflow-x-auto"><table className="w-full border-collapse text-left">
          <thead><tr className="text-dim text-[12.5px]">{['Restaurant', 'Owner', 'Contact', 'Address', 'Status', 'Applied', 'Follow-up'].map((h) => <th key={h} className="font-medium py-2 pr-4 border-b border-b-line2">{h}</th>)}</tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id} className="border-b border-b-line2 stagger">
              <td className="py-3 pr-4"><Link to="/requests/$id" params={{ id: String(r.id) }} className="font-semibold">{r.restaurantName}</Link><DemoBadge r={r} /><div className="text-dim text-[12.5px]">{r.city}</div></td>
              <td className="pr-4">{r.ownerName}</td><td className="pr-4 text-muted">{r.phone}<div className="text-[12.5px]">{r.email}</div></td>
              <td className="pr-4 text-muted">{r.wantedSlug}</td>
              <td className="pr-4"><div className={'flex items-center gap-2 ' + (STATUS_COLOR[r.status] ?? '')}><StatusSelect r={r} /></div></td>
              <td className="pr-4 text-muted whitespace-nowrap">{ago(r.createdAt)}</td>
              <td className={'whitespace-nowrap ' + (isDue(r.followUpAt) && r.status !== 'live' && r.status !== 'rejected' ? 'text-amber' : 'text-muted')}>{r.followUpAt ? new Date(r.followUpAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
