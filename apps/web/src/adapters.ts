// The web side of @dineos/core: the things core may not touch itself (localStorage, location, document).
import type { CoreOptions, Storage } from '@dineos/core';
import { pausedStore } from './paused';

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

/** Signed out by the server: back to the right sign-in page */
const onAuthLost = () => { const here = location.pathname; if (here === '/staff' || here === '/admin/login') return; location.href = here.startsWith('/staff') ? '/staff' : '/admin/login'; };

/** This restaurant is switched off: the app shows the Paused screen */
const onPaused = () => pausedStore.set();

export const coreOptions: CoreOptions = { baseUrl, wsUrl, storage: webStorage, onAuthLost, onPaused };
