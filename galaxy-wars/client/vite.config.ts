import { defineConfig } from 'vite';

const server = process.env.GW_SERVER ?? 'http://localhost:8787';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    proxy: {
      '/api': server,
      '/health': server,
      '/ws': { target: server.replace(/^http/, 'ws'), ws: true },
    },
  },
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
});
