import { Link } from '@tanstack/react-router';

/** A page that needs a feature the restaurant's plan does not include (direct visits to hidden routes land here) */
export default function NotAvailable() {
  return (
    <div className="flex items-center justify-center p-10 phone:p-6 min-h-[60vh]">
      <div className="w-[min(440px,100%)] flex flex-col items-center gap-3 text-center [animation:page-in_var(--t-base)_var(--ease)]">
        <div className="w-14 h-14 rounded-full border border-edge flex items-center justify-center text-brand" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
        </div>
        <h1 className="font-brand font-bold text-[26px] m-0 mt-1">Not available on your plan</h1>
        <p className="text-muted m-0">This part of DineOS is not switched on for your restaurant. Ask your DineOS contact to add it to your plan.</p>
        <div className="flex gap-2.5 mt-3 flex-wrap justify-center">
          <button className="h-11 px-6 rounded-full border border-edge bg-transparent text-fg font-semibold" onClick={() => (window.history.length > 1 ? window.history.back() : location.assign('/'))}>Go back</button>
          <Link to="/" className="h-11 px-6 rounded-full bg-brand text-brand-fg font-semibold inline-flex items-center">Home</Link>
        </div>
      </div>
    </div>
  );
}
