import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: Vite serves the UI; /api and /audio proxy to the Node server.
// Prod: `vite build` → web/dist, served by the Node server directly.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // expose on the LAN for controller devices
    proxy: {
      '/api': 'http://localhost:8080',
      '/audio': 'http://localhost:8080',
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
