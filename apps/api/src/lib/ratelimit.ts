import type { Context } from 'hono';
import { isIP } from 'node:net';

/**
 * The caller's address, used by every rate limiter. It is X-Real-IP, which nginx sets from the real visitor address
 * (see deploy/nginx.conf; nginx overwrites whatever the client sent), and in development, with no proxy, the socket address.
 * X-Forwarded-For is never used: a client can write anything in it.
 */
export function clientIp(c: Context): string {
  const real = c.req.header('x-real-ip')?.trim();
  if (real && isIP(real)) return real;
  return (c.env as any)?.incoming?.socket?.remoteAddress || 'unknown';
}

/** Small in-memory limiter. Resets when the API restarts. */
export type Limiter = {
  /** counts one hit; false when the key already used up its hits in the window */
  (key: string): boolean;
  /** true when the key has used up its hits (does not count) */
  blocked(key: string): boolean;
  /** counts one hit without checking (for failures only) */
  hit(key: string): void;
  /** hits for this key inside the window */
  count(key: string): number;
};

export function limiter(max: number, windowMs: number): Limiter {
  const hits = new Map<string, number[]>();
  const recent = (key: string, now = Date.now()) => { const r = (hits.get(key) ?? []).filter((t) => now - t < windowMs); hits.set(key, r); return r; };
  const sweep = (now: number) => { if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k); };
  const fn = ((key: string) => {
    const now = Date.now(); const r = recent(key, now);
    if (r.length >= max) return false;
    r.push(now); sweep(now); return true;
  }) as Limiter;
  fn.blocked = (key) => recent(key).length >= max;
  fn.count = (key) => recent(key).length;
  fn.hit = (key) => { const now = Date.now(); recent(key, now).push(now); sweep(now); };
  return fn;
}
