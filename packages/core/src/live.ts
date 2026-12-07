import { useEffect, useState } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import type { LiveEvent } from '@dineos/shared';
import { useCore } from './provider';
import { qk } from './keys';
import { rt, type Timer } from './runtime';

/** What each server event changes. Only these queries are refetched, never the whole cache. */
const AFFECTS: Record<LiveEvent['type'], readonly (readonly unknown[])[]> = {
  'order.created': [qk.orders(), qk.dashboard(), qk.kitchenQueue(), qk.tables(), ['table'], qk.tasks(), qk.activity(), qk.myStats(), ['g-session'], ['bill']],
  'item.updated': [qk.kitchenQueue(), qk.done(), qk.orders(), qk.dashboard(), qk.tables(), ['table'], qk.activity(), qk.myStats(), ['g-session'], qk.tasks(), ['bill']],
  'task.updated': [qk.tasks(), qk.dashboard(), qk.activity(), qk.tables(), ['table']],
  'table.updated': [qk.tables(), ['table'], qk.dashboard(), qk.orders(), qk.bills(), ['bill'], qk.activity(), qk.myStats(), ['g-session'], qk.staff()],
  'staff.updated': [qk.kitchenQueue(), qk.staff(), qk.me(), qk.tables(), qk.dashboard(), qk.tasks(), qk.activity()],
  'menu.updated': [qk.menu(), qk.publicMenu(), qk.stock(), qk.activity(), ['g-table']],
  'settings.updated': [qk.settings(), qk.me(), qk.tenant(), qk.staff(), qk.dashboard()],
  'areas.updated': [qk.areas(), qk.tables()],
};

/** Refetches the queries these events affect (the screen's active queries; unused cached data is just marked stale) */
export function invalidateFor(qc: QueryClient, types: Iterable<LiveEvent['type']>) {
  const seen = new Set<string>();
  for (const t of types) for (const key of AFFECTS[t] ?? []) {
    const id = JSON.stringify(key);
    if (seen.has(id)) continue;
    seen.add(id);
    qc.invalidateQueries({ queryKey: key as unknown[] });
  }
}

/**
 * Opens the live socket for a signed-in person (staff or guest token) and refetches the queries each event affects.
 * Reconnects by itself. Returns whether the socket is open.
 */
export function useLive(token: string | null | undefined) {
  const { queryClient: qc, wsUrl } = useCore();
  const [online, setOnline] = useState(false);
  useEffect(() => {
    if (!token) return;
    let ws: ReturnType<typeof open> | null = null; let stop = false; let retry: Timer | undefined; let flush: Timer | undefined;
    const pending = new Set<LiveEvent['type']>();
    function open() {
      const s = new rt.WebSocket(`${wsUrl}/ws?token=${encodeURIComponent(token as string)}`);
      s.onopen = () => setOnline(true);
      s.onmessage = (m) => {
        let ev: LiveEvent | null = null;
        try { ev = JSON.parse(String(m.data)); } catch { /* not ours */ }
        if (!ev?.type) return;
        pending.add(ev.type);
        rt.clearTimeout(flush);
        flush = rt.setTimeout(() => { const t = [...pending]; pending.clear(); invalidateFor(qc, t); }, 150);
      };
      s.onclose = () => { setOnline(false); if (!stop) retry = rt.setTimeout(() => { ws = open(); }, 2000); };
      return s;
    }
    ws = open();
    // safety net if the socket drops silently: refetch what is on screen
    const poll = rt.setInterval(() => { qc.refetchQueries({ type: 'active' }); }, 30000);
    return () => { stop = true; rt.clearTimeout(retry); rt.clearTimeout(flush); rt.clearInterval(poll); ws?.close(); };
  }, [token, qc, wsUrl]);
  return online;
}
