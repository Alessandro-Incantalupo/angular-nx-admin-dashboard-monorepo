import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';

// Its own port: the default ones may be taken by other dev servers.
const port = 4317;
const devServerURL = `http://localhost:${port}`;

// For CI, you may want to set BASE_URL to the deployed application.
const baseURL = process.env['BASE_URL'] || devServerURL;

// `openHtmlReport: 'never'`: a failed run must end, not wait on a report server.
const preset = nxE2EPreset(__filename, {
  testDir: './src',
  openHtmlReport: 'never',
});

/**
 * See https://playwright.dev/docs/test-configuration.
 * The API is faked in the browser (`src/support/fake-api.ts`): no backend runs.
 */
export default defineConfig({
  ...preset,
  // A line per test in the log, plus the preset's HTML report.
  reporter: [
    ['list'],
    ...(Array.isArray(preset.reporter) ? preset.reporter : []),
  ],
  use: {
    baseURL,
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },
  /* Run the dev server before starting the tests; never attach to someone else's server on this port. */
  webServer: {
    command: `pnpm exec nx run admin-dashboard:serve --configuration=development --port=${port}`,
    url: devServerURL,
    reuseExistingServer: false,
    timeout: 180_000,
    cwd: workspaceRoot,
  },
  // Chromium only: the only Playwright browser installed here.
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
