import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    // changeOrigin: false keeps the browser's Host header (platform-dineos.localhost:5174): the API only answers /api/platform on that host
    proxy: { '/api': { target: process.env.API_PROXY ?? 'http://localhost:4000', changeOrigin: false }, '/uploads': { target: process.env.API_PROXY ?? 'http://localhost:4000', changeOrigin: false } },
  },
});
