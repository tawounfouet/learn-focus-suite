import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout avec l'API réelle (VITE_API=http) : `npm run test:e2e:live`.
// Prérequis : l'API sur http://localhost:8000 (données de démonstration chargées, mot de passe dans
// LH_SEED_PASSWORD) et Mailpit sur http://localhost:8025 (Docker Compose fournit les deux).
const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./e2e-live",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    launchOptions: executablePath ? { executablePath, args: ["--no-proxy-server"] } : undefined,
  },
  projects: [{ name: "live", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Build en mode API réelle, servi par `vite preview` qui relaie /api vers le backend.
    command: "npm run build:api -- --outDir dist-live && npx vite preview --outDir dist-live --port 4173",
    url: "http://localhost:4173",
    // Même politique CSP qu'en production, avec le stockage local (s3rver) comme origine des médias.
    env: { LH_PREVIEW_CSP: "1", LH_PREVIEW_MEDIA: process.env.LH_PREVIEW_MEDIA ?? "http://localhost:9100" },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
