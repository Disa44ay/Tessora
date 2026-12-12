import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:4173/Tessora/' },
  // Task 10: a wide window shows the sidebar and a phone window shows the bottom tab bar, so the smoke test runs at both.
  projects: [
    { name: 'wide', use: { viewport: { width: 1280, height: 720 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/Tessora/',
    reuseExistingServer: false,
  },
})
