import type { ReactNode } from 'react';
import { Shell } from './_impl/shell/Shell';

/** The frame around every /staff page (waiter and chef; owners and managers also open the take-order page here). The routes decide who may enter. */
export default function StaffLayout({ children }: { children: ReactNode }) {
  return <Shell roles={['owner', 'manager', 'admin', 'waiter', 'chef']}>{children}</Shell>;
}
