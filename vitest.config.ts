import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/domain/**", "src/data/**", "src/lib/**"],
      // Code dépendant du navigateur réel (canvas, thème) : couvert par les tests Playwright.
      exclude: [
        "src/data/seed/**",
        "src/lib/image.ts",
        "src/lib/chart-theme.ts",
        "src/**/*.test.*",
        "src/domain/types.ts",
      ],
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 70 },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
