/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Production builds are served from https://machangdoniel.github.io/ChessForge/.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/ChessForge/' : '/',
  plugins: [react()],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
}));
