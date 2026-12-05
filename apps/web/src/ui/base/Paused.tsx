/** Shown on every page while the restaurant is switched off (suspended or deactivated by the platform team). It works without any restaurant data. */
export default function Paused() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-bg">
      <div className="w-[min(420px,100%)] flex flex-col items-center gap-3 text-center [animation:page-in_var(--t-base)_var(--ease)]">
        <div className="w-16 h-16 rounded-full border border-edge flex items-center justify-center text-brand" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M9 6v12M15 6v12" /></svg>
        </div>
        <h1 className="font-brand font-bold text-[28px] m-0 mt-2">This restaurant is paused</h1>
        <p className="text-muted m-0 max-w-[360px]">It is not taking orders or sign-ins right now. Your orders and tables are safe, and everything comes back when the restaurant is switched on again.</p>
        <div className="flex gap-2.5 mt-4 flex-wrap justify-center">
          <button className="h-11 px-6 rounded-full border-0 bg-brand text-brand-fg font-semibold active:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]" onClick={() => location.reload()}>Try again</button>
        </div>
        <p className="text-dim text-[12.5px] m-0 mt-4 pt-4 border-t border-t-line2 w-full">If you work here, ask the restaurant owner to contact DineOS.</p>
      </div>
    </div>
  );
}
