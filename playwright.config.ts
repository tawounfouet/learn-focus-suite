import { defineConfig, devices } from "@playwright/test";

// Les tests s'exécutent sur le build de production servi par `vite preview`.
// PW_CHROMIUM_PATH permet d'utiliser un Chrome déjà installé (sinon : `npx playwright install chromium`).
const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:4173",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
    launchOptions: executablePath ? { executablePath, args: ["--no-proxy-server"] } : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, hasTouch: true },
      grep: /@mobile/,
    },
  ],
  webServer: {
    command: "npm run preview -- --port 4173 --strictPort",
    url: "http://localhost:4173",
    // Même politique CSP qu'en production (security/csp.json).
    env: { LH_PREVIEW_CSP: "1" },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
