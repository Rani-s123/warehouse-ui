import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.UI_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:3000';
const jsonOutput = process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || 'test-results/results.json';

// The evaluator starts the UI and API itself, so there is deliberately no `webServer` block.
// Tests share one live database, so they run serially in a fixed order.
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['json', { outputFile: jsonOutput }]],
  use: {
    baseURL,
    // Tracing snapshots every action and was observed to stall runs on slow disks; opt in with PW_TRACE=1.
    trace: process.env.PW_TRACE === '1' ? 'retain-on-failure' : 'off',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
