import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the Express server runs on :3000 and Vite on :5173.
// The /api proxy lets the SPA call the same relative URLs as in production.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 350,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'dexie'],
          dictionaries: [
            './src/data/numbers.json',
            './src/data/keywords.json',
            './src/data/regional-packs.json',
            './src/data/danger-rules.json',
            './src/data/asha-questions.json',
          ],
        },
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
} as never);
