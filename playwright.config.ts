import { defineConfig, devices } from '@playwright/test';

const PORT = 5179;
const BASE_URL = `http://localhost:${PORT}/vue-drill/`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // The default (half the CPU cores) started 10 workers here and they crashed; 4 is stable.
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: BASE_URL,
    // Dates on screen follow the browser's time zone; pin it to the sites' (UTC+7).
    timezoneId: 'Asia/Bangkok',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
  ],
  webServer: {
    // Test the production build, not the dev server: the dev server sends hundreds of
    // separate files and parallel browsers ran out of connections (ERR_INSUFFICIENT_RESOURCES).
    // It builds into dist-e2e so the demo-data build never replaces the real dist.
    command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: BASE_URL,
    // Always start our own server: an already-running one may be connected to the real database.
    reuseExistingServer: false,
    timeout: 180_000,
    // Blank Supabase settings make the app use its built-in demo data, so tests never
    // read or write the real database. tests/e2e/fixtures.ts also blocks any Supabase call.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', VITE_SUPABASE_ANON_KEY: '' },
  },
});
