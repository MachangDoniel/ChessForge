/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Production builds are served from https://machangdoniel.github.io/ChessForge/.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/ChessForge/' : '/',
  plugins: [react()],
  worker: { format: 'es' },
  // The RevenueCat SDK (~1 MB) is its own chunk, loaded only when a real key is set.
  build: { chunkSizeWarningLimit: 1100 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
}));
