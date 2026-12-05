import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createCore, CoreProvider } from '@dineos/core';
import { coreOptions } from '../adapters';
import { applyBranding } from '../branding';
import { Home } from './Home';
import { Apply } from './Apply';
import { Find } from './Find';

/** The product site has three pages, so it uses a tiny path switch instead of the restaurant app's router. */
const go = (path: string) => { history.pushState(null, '', path); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); };

export function A({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return <a href={to} className={className} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); go(to); }}>{children}</a>;
}

function Site() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => { const f = () => setPath(location.pathname); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f); }, []);
  const page = path.startsWith('/apply') ? <Apply /> : path.startsWith('/find') ? <Find /> : <Home />;
  return (
    <div className="min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-8 py-5 border-b border-b-line2 phone:px-5">
        <A to="/" className="font-brand font-bold text-[22px]">DineOS</A>
        <nav className="flex items-center gap-6 text-muted phone:gap-4">
          <A to="/find" className="hover:text-fg [transition:color_var(--t-base)_var(--ease)] phone:text-[13px]">Find your restaurant</A>
          <A to="/apply" className="h-10 px-5 rounded-brand-20 bg-brand text-brand-fg font-semibold inline-flex items-center active:[transform:scale(.98)] [transition:transform_var(--t-fast)_var(--ease)]">Apply</A>
        </nav>
      </header>
      <main key={path} className="flex-1 [animation:page-in_var(--t-base)_var(--ease)]">{page}</main>
      <footer className="px-8 py-6 border-t border-t-line2 text-dim text-[12.5px] flex justify-between phone:px-5 phone:flex-col phone:gap-1"><span>© DineOS</span><span>Restaurant management for Indian restaurants and cafes</span></footer>
    </div>
  );
}

// the product site has no sign-in, but it uses the same core for its calls (address check, apply, find)
const core = createCore(coreOptions);
void applyBranding(undefined);   // the default look and its brand font
createRoot(document.getElementById('root')!).render(<StrictMode><CoreProvider core={core}><Site /></CoreProvider></StrictMode>);
