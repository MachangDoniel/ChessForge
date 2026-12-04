import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5198' },
  // Online tests run when E2E_SERVER_URL points at a running server (cd server && npx wrangler dev).
  webServer: {
    command: 'npx vite --port 5198 --strictPort --bypass-lock', port: 5198, reuseExistingServer: true,
    env: { VITE_SERVER_URL: process.env.E2E_SERVER_URL ?? '' },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
});
