import type { Context } from 'hono';
import { stripMoney, canSeeMoney } from '@dineos/shared';
import { randomBytes } from 'node:crypto';

/** JSON response that removes money fields for roles that may not see money (admin, chef). */
/**
 * JSON response that removes money fields for roles that may not see money (admin, chef).
 * Call it as out<Type>(c, ...) with the response type from @dineos/shared, so the route and the client cannot drift apart.
 * The type describes the full (owner/manager) response; the money keys are simply missing for admin and chef.
 */
/** What a route may hand over for response type T: timestamps may still be Date objects (JSON turns them into ISO strings) */
export type Wire<T> = T extends string ? string | Date : T extends readonly (infer U)[] ? readonly Wire<U>[] : T extends object ? { [K in keyof T]: Wire<T[K]> } : T;

export function out<T>(c: Context, data: Wire<T>, status = 200) {
  const s = c.get('staff');
  const body = s && !canSeeMoney(s.role) ? stripMoney(data) : data;
  return c.json(body as any, status as any);
}

/** Plain JSON response with a checked type (no money filtering). Use reply<Type>(c, ...) with the type from @dineos/shared. */
export function reply<T>(c: Context, data: Wire<T>, status = 200) {
  return c.json(data as any, status as any);
}

export const token = (n = 12) => randomBytes(n).toString('base64url');
export const now = () => new Date();
