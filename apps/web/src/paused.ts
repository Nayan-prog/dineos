// A tiny store: "this restaurant is paused". adapters.ts sets it when the API answers PAUSED; the app shows the Paused screen.
let paused = false;
const listeners = new Set<() => void>();
export const pausedStore = {
  get: () => paused,
  set: () => { if (!paused) { paused = true; listeners.forEach((l) => l()); } },
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
};
