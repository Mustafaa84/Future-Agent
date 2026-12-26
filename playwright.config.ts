import { defineConfig } from '@playwright/test'

// Runs against a real deployment, not a dev server: the point is to catch what
// a visitor would hit after a deploy.
//
//   BASE_URL=https://futureagent.net npx playwright test
//
// There is no automatic runner yet: GitHub Actions cannot start jobs on this
// account (billing lock), so this runs on demand and after each deploy.

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: 1,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL || 'https://futureagent.net',
    viewport: { width: 390, height: 844 },
    isMobile: false,
    // Named so the /go/ route does not count the suite's clicks as visitors.
    userAgent:
      'futureagent-e2e/1.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    // Same reason, one layer up: a page view the suite triggers is our checking,
    // not a reader, and the site drops a view carrying this header.
    extraHTTPHeaders: { 'x-futureagent-internal': '1' },
    screenshot: 'only-on-failure',
    trace: 'off',
  },
})
