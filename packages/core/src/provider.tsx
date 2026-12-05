import { createContext, useContext, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Core } from './core';

const Ctx = createContext<Core | null>(null);

/** Puts the core (and its query cache) in reach of every hook below it */
export function CoreProvider({ core, children }: { core: Core; children: ReactNode }) {
  return <Ctx.Provider value={core}><QueryClientProvider client={core.queryClient}>{children}</QueryClientProvider></Ctx.Provider>;
}

export function useCore(): Core {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCore needs <CoreProvider>');
  return c;
}
