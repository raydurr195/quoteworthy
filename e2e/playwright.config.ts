import { defineConfig, devices } from '@playwright/test';

/**
 * Runs the exported web build against the mock API server.
 * `npm run e2e` from the repo root builds nothing; run `npm -w app run export:web` first.
 */
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:8081',
    ...devices['Pixel 7'],
    screenshot: 'only-on-failure',
    // Honour a pre-installed browser (CI images / sandboxes) instead of downloading one.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: [
    { command: 'LLM_MODE=mock MOCK_DELAY_MS=200 PORT=8787 npx tsx server/src/index.ts', port: 8787, reuseExistingServer: true, cwd: '..' },
    { command: 'node e2e/serve.mjs app/dist 8081', port: 8081, reuseExistingServer: true, cwd: '..' },
  ],
});
