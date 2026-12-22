import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests drive the built application in real Chromium with real mouse and keyboard input.
 * This container has no GPU, so WebGL runs on SwiftShader (software). Frame rates measured here say
 * nothing about a real laptop; correctness does.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1366, height: 768 },
    acceptDownloads: true,
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npm run build && npm run preview -- --strictPort', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 120_000 },
});
