import type { ReactNode } from 'react';
import { Shell } from './_impl/shell/Shell';

/** The frame around every /admin page: top bar, sidebar (desktop), top bar + drawer + bottom nav (phone) */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <Shell roles={['owner', 'manager', 'admin']}>{children}</Shell>;
}
