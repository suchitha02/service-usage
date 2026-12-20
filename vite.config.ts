import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The client lives in /client and builds into /dist/client, which the Express server serves.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  // Recharts is most of the bundle (~650 kB, ~190 kB gzipped). Fine for an internal tool.
  build: { outDir: '../dist/client', emptyOutDir: true, chunkSizeWarningLimit: 800 },
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
