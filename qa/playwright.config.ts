import { defineConfig } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import base from '../playwright.config';

/**
 * Visual QA (`.claude/skills/visual-qa`): a measuring run, NOT a test. It is outside `e2e/`, so the pipeline never runs it.
 *   npm run build && npx playwright test --config qa/playwright.config.ts --trace off
 * The app and the mock servers are started as for the browser tests (same ports: never at the same time as another run).
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const servers = Array.isArray(base.webServer) ? base.webServer : base.webServer ? [base.webServer] : [];

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'visual.spec.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 300_000,
  reporter: [['list']],
  use: { ...base.use, actionTimeout: 10_000 }, // a view that cannot be reached is reported, not waited on
  outputDir: resolve(root, 'test-results/visual-qa'),
  webServer: servers.map((s) => ({ ...s, cwd: root })),
});
