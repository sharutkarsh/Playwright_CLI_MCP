import path from 'path';
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve('.env') });

/**
 * See https://playwright.dev/docs/test-configuration.
 *
 * AI Feature Notes:
 *
 * Feature 1 — AI Test Generation:
 *   Generated specs should import from 'tests/fixtures/index.ts' to receive
 *   typed page objects as parameters instead of instantiating them manually.
 *   The fixture file is at tests/fixtures/index.ts.
 *
 * Feature 2 — Self-Healing Locators:
 *   trace: 'on' ensures every test run (not just retries) produces a trace file.
 *   video: 'retain-on-failure' keeps video evidence for the healing script to
 *   reference when identifying what the page looked like when the locator broke.
 *   Both are read by scripts/heal.ts and the CI heal job.
 */
export default defineConfig({
  testDir: './tests',

  /* Run tests in files in parallel */
  fullyParallel: false,

  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,

  /* Retry on CI only — gives the self-healing loop a second attempt before
     the heal job kicks in. Set to 2 so the heal script sees a definitive
     failure rather than a transient flake. */
  retries: process.env.CI ? 2 : 0,

  /* Opt out of parallel tests on CI to keep worker logs clean for the
     healing script's error-context parsing. */
  workers: process.env.CI ? 1 : 4,

  /* Reporter: html for local review + github for CI PR annotations */
  reporter: process.env.CI
    ? [['html'], ['github']]
    : 'html',

  use: {
    /* Base URL — used by SauceDemo page objects that call page.goto('/') */
    baseURL: 'https://www.saucedemo.com',

    /* Screenshot on every test — provides visual evidence for healing log */
    screenshot: 'on',

    /* Trace always on (not just on retry) so the healing script can read
       the full action log, DOM snapshots, and network calls for any failure.
       Traces are stored in test-results/ and uploaded as CI artifacts. */
    trace: 'on',

    /* Video retained only on failure — keeps CI artifact size manageable
       while still giving the healing script a visual replay of the broken run. */
    video: 'retain-on-failure',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'edge',
      use: { ...devices['Desktop Edge'] },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
