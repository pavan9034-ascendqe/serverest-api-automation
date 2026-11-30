import { defineConfig } from '@playwright/test';
import { env } from './config/environments';

/** All tests run against the live ServeRest server: https://serverest.dev */
export default defineConfig({
  testDir: './tests',
  // Long enough to absorb a rate-limit wait (Retry-After) on the shared live server.
  timeout: 180_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: env.workers,
  outputDir: 'reports/test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    ['junit', { outputFile: 'reports/junit/results.xml' }],
    ['json', { outputFile: 'reports/json/results.json' }],
  ],
  use: {
    baseURL: env.baseURL,
    extraHTTPHeaders: { Accept: 'application/json', 'Content-Type': 'application/json' },
  },
  projects: [{ name: env.name }],
});
