import type { ReactNode } from 'react';

/** The page container of the guest QR flow. `centered` is used by the thank-you page. */
export default function GuestLayout({ children, centered }: { children: ReactNode; centered?: boolean }) {
  return <div className={'max-w-120 my-0 mx-auto min-h-screen pt-4 px-5 pb-30 flex flex-col gap-4.5' + (centered ? ' justify-center text-center items-center' : '')}>{children}</div>;
}
