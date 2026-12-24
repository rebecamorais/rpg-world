import { defineConfig, devices } from '@playwright/test';

import { BASE_URL, E2E_PORT, appEnv } from './e2e/support/env';

const isCI = !!process.env.CI;
const isVisual = !!process.env.VISUAL;
// Tests are picked by suffix, wherever they live: `.e2e.test.ts`, with `.mobile.e2e.test.ts` for the
// phone and `.visual.e2e.test.ts` for the visual baselines
const E2E_TESTS = /\.e2e\.test\.ts$/;
const MOBILE_TESTS = /\.mobile\.e2e\.test\.ts$/;
const VISUAL_TESTS = /\.visual\.e2e\.test\.ts$/;
// Anchored at this folder: `.claude/` holds the worktrees, whose copies of the tests must not run
// from the main checkout, but a worktree's own path also passes through `.claude/`. A project's
// testIgnore replaces this one, so every project repeats it.
const ROOT = escapeRegExp(import.meta.dirname);
const IGNORED = [
  /\/node_modules\//,
  new RegExp(`^${ROOT}/\\.claude/`),
  new RegExp(`^${ROOT}/\\.stryker-tmp/`),
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default defineConfig({
  testDir: '.',
  testMatch: E2E_TESTS,
  testIgnore: IGNORED,
  globalSetup: './e2e/support/global-setup.ts',
  // Every test signs in its own user, so tests don't share data and can run in parallel
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // Playwright's default is half the cores: 12 browsers here, which with another project's suite ran the
  // computer out of memory (24/12). `--workers` still overrides it
  workers: isCI ? undefined : 3,
  // A test that fails and then passes on the retry fails the run: it shows on the PR that made it
  // flaky, instead of weeks later on someone else's. The weekly hunt (e2e-flake-hunt.yml) runs
  // without retries and repeats the suite, to catch the ones a single run misses
  failOnFlakyTests: isCI,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.001 },
  },
  snapshotPathTemplate: '{testDir}/e2e/visual/__screenshots__/{projectName}/{arg}{ext}',
  projects: isVisual
    ? [
        // Visual baselines of the main screens (*.visual.e2e.test.ts), only with `npm run test:visual`
        { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testMatch: VISUAL_TESTS },
        { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: VISUAL_TESTS },
      ]
    : [
        {
          name: 'chromium',
          use: { ...devices['Desktop Chrome'] },
          testIgnore: [...IGNORED, MOBILE_TESTS, VISUAL_TESTS],
        },
        // Phone layout: navigation drawer, mobile-only controls (*.mobile.e2e.test.ts)
        { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: MOBILE_TESTS },
      ],
  webServer: {
    // Production build: the same bundle, CSP and proxy that run in production.
    // Node closes a connection idle for 6 s (5 s plus a 1 s buffer). A test that spent exactly that
    // long in the UI reused it for its next `page.request` call and got ECONNRESET, so here a
    // connection may stay idle longer than any test does (production keeps its own setting)
    command: `npm run build && npm run start -- -p ${E2E_PORT} --keepAliveTimeout 70000`,
    url: BASE_URL,
    env: appEnv(),
    timeout: 300_000,
    // Never test a server that was already there: it can be another project's or another worktree's
    // (24/12: baselines came out with another app's login). A taken port stops the run instead
    reuseExistingServer: false,
  },
});
