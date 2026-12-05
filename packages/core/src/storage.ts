/** Where core keeps small things (the saved sign-in, the notification marker). Web passes localStorage, mobile passes SecureStore. */
export type Storage = {
  get(key: string): string | null | Promise<string | null>;
  set(key: string, value: string): void | Promise<void>;
  remove(key: string): void | Promise<void>;
};

const isPromise = (x: unknown): x is Promise<unknown> => !!x && typeof (x as { then?: unknown }).then === 'function';

/**
 * A small synchronous view of a Storage. With a synchronous adapter (localStorage) values are there immediately; with an
 * asynchronous one (SecureStore) a key is read once and `subscribe` listeners are told when it arrives.
 */
export function createKv(storage: Storage) {
  const cache = new Map<string, string | null>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const safe = <T,>(fn: () => T): T | undefined => { try { return fn(); } catch { return undefined; } }; // private mode, blocked storage
  return {
    get(key: string): string | null {
      if (cache.has(key)) return cache.get(key)!;
      const r = safe(() => storage.get(key));
      if (isPromise(r)) { cache.set(key, null); r.then((v) => { cache.set(key, v); notify(); }, () => {}); return null; }
      cache.set(key, r ?? null);
      return r ?? null;
    },
    set(key: string, value: string) { cache.set(key, value); safe(() => { const r = storage.set(key, value); if (isPromise(r)) r.catch(() => {}); }); notify(); },
    remove(key: string) { cache.set(key, null); safe(() => { const r = storage.remove(key); if (isPromise(r)) r.catch(() => {}); }); notify(); },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  };
}
export type Kv = ReturnType<typeof createKv>;
