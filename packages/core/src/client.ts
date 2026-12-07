import { rt } from './runtime';

/** An error from the API. `code` is PAUSED (restaurant switched off), FEATURE_OFF (not on this restaurant's plan) or undefined. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export type ApiOptions = { method?: string; body?: unknown; token?: string | null };
export type Api = <T = unknown>(path: string, opts?: ApiOptions) => Promise<T>;

export type ClientConfig = {
  baseUrl: string;
  /** the signed-in staff token (used when a call does not pass its own `token`) */
  getToken: () => string | null;
  /** a 401 on a call that used the saved staff token: the session is gone */
  onAuthLost: () => void;
  /** the restaurant is switched off (code PAUSED) */
  onPaused?: () => void;
};

/** fetch wrapper: JSON in and out, bearer token, errors mapped to ApiError */
export function createClient(cfg: ClientConfig): Api {
  return async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
    const token = opts.token === undefined ? cfg.getToken() : opts.token;
    // a FormData (file upload) goes as it is; the runtime sets its content type
    const form = typeof (opts.body as { append?: unknown } | null | undefined)?.append === 'function';
    const res = await rt.fetch(cfg.baseUrl + path, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers: { ...(form ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: opts.body ? (form ? (opts.body as object) : JSON.stringify(opts.body)) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; code?: string } | null;
    if (res.status === 401 && opts.token === undefined) cfg.onAuthLost();
    if (json?.code === 'PAUSED') cfg.onPaused?.();
    if (!res.ok) throw new ApiError(res.status, json?.error ?? 'Something went wrong', json?.code);
    return json as unknown as T;
  };
}
