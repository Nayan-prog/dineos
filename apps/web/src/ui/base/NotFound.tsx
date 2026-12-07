import { Link } from '@tanstack/react-router';

/** Unknown address or page */
export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-bg">
      <div className="w-[min(420px,100%)] flex flex-col items-center gap-2 text-center [animation:page-in_var(--t-base)_var(--ease)]">
        <div className="font-brand font-bold text-[72px] leading-none text-brand">404</div>
        <h1 className="font-brand font-bold text-[24px] m-0 mt-2">Page not found</h1>
        <p className="text-muted m-0">The page you opened does not exist, or the address is not a restaurant on DineOS.</p>
        <Link to="/" className="mt-4 h-11 px-6 rounded-full bg-brand text-brand-fg font-semibold inline-flex items-center">Go to the home page</Link>
      </div>
    </div>
  );
}
