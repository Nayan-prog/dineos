import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const api = process.env.API_PROXY ?? 'http://localhost:4000';
// changeOrigin: false keeps the browser's Host header (xyz-dineos.localhost:5173), which is how the API finds the restaurant
const proxy = {
  '/api': { target: api, changeOrigin: false },
  '/uploads': { target: api, changeOrigin: false },
  '/ws': { target: api.replace(/^http/, 'ws'), ws: true, changeOrigin: false },
};

/**
 * Screen files are loaded one at a time (screens.ts, import.meta.glob), so every screen is its own file in dist/assets.
 * Name them after where they live, so a restaurant's own screens are recognisable (and checkable): ui-tenant-<slug>-<Screen>,
 * ui-theme-<theme>-<Screen>, ui-base-<Screen>.
 */
const chunkName = (facade: string | null | undefined, fallback: string) => {
  const f = facade?.replace(/\\/g, '/');
  const m = f && /\/src\/ui\/(tenants|themes)\/([^/]+)\/([^/]+)\.tsx$/.exec(f);
  if (m) return `ui-${m[1] === 'tenants' ? 'tenant' : 'theme'}-${m[2]}-${m[3]}`;
  const b = f && /\/src\/ui\/base\/([^/]+)\.tsx$/.exec(f);
  return b ? `ui-base-${b[1]}` : fallback;
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
  build: { rollupOptions: { output: { chunkFileNames: (c) => `assets/${chunkName(c.facadeModuleId, '[name]')}-[hash].js` } } },
});
