import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // changeOrigin: false keeps the browser's Host header (xyz-dineos.localhost:5173), which is how the API finds the restaurant
    proxy: { '/api': { target: process.env.API_PROXY ?? 'http://localhost:4000', changeOrigin: false }, '/ws': { target: (process.env.API_PROXY ?? 'http://localhost:4000').replace(/^http/, 'ws'), ws: true, changeOrigin: false } },
  },
});
