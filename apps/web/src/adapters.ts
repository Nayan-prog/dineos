// The web side of @dineos/core: the things core may not touch itself (localStorage, location, document).
import type { CoreOptions, Storage } from '@dineos/core';

/** Where core keeps the saved sign-in: this browser's localStorage */
export const webStorage: Storage = {
  get: (k) => localStorage.getItem(k),
  set: (k, v) => localStorage.setItem(k, v),
  remove: (k) => localStorage.removeItem(k),
};

const API_URL = import.meta.env.VITE_API_URL as string | undefined;

/** Same-origin /api in the browser (the dev server and nginx pass the Host header on, which is how the API finds the restaurant) */
export const baseUrl = API_URL ?? '/api';

/** ws://host or wss://host, unless the API lives somewhere else */
export const wsUrl = (API_URL ?? '').replace(/^http/, 'ws').replace(/\/api$/, '') || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;

/** Signed out by the server: back to the sign-in page */
const onAuthLost = () => { if (!location.pathname.startsWith('/login')) location.href = '/login'; };

/** This restaurant is switched off: plain message (the real design comes in a later phase) */
const onPaused = () => {
  document.body.replaceChildren(Object.assign(document.createElement('p'), { textContent: 'This restaurant is paused', style: 'padding:48px 24px;text-align:center;font:16px Inter,system-ui,sans-serif' }));
};

export const coreOptions: CoreOptions = { baseUrl, wsUrl, storage: webStorage, onAuthLost, onPaused };
