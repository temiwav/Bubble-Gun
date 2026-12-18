import { defineConfig } from '@playwright/test';

/**
 * End-to-end browser tests for the BubbleRush shopping journey.
 *
 * Requirements:
 *   - `pnpm dlx playwright install chromium` (browser download, once)
 *   - API running with a migrated + seeded database (`pnpm dev:api`)
 *
 * Run: `pnpm --filter @bubblerush/web test:e2e`
 * The web dev server is started automatically by Playwright.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  retries: 1,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
