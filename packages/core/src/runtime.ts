/**
 * The few things core needs from the JavaScript runtime. They exist in browsers and in React Native, but core is compiled without the DOM
 * library on purpose, so nothing browser-only (window, document, localStorage, location) can be used by mistake.
 */
type Res = { ok: boolean; status: number; json(): Promise<unknown> };
type Socket = { onopen: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: (() => void) | null; close(): void };
type Timer = unknown;
export const rt = globalThis as unknown as {
  fetch(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string | object }): Promise<Res>;
  WebSocket: new (url: string) => Socket;
  FormData: new () => { append(name: string, value: unknown, filename?: string): void };
  setTimeout(fn: () => void, ms: number): Timer;
  clearTimeout(t: Timer | undefined): void;
  setInterval(fn: () => void, ms: number): Timer;
  clearInterval(t: Timer | undefined): void;
};
export type { Socket, Timer };
