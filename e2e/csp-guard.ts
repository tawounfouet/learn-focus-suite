import { test as base, expect } from "@playwright/test";

/**
 * Fait échouer tout test pendant lequel le navigateur signale une violation de la CSP
 * (security/csp.json, appliquée par `vite preview` avec LH_PREVIEW_CSP=1) : une ressource bloquée
 * ne casse pas toujours un parcours, mais elle le casserait en production.
 */
export const test = base.extend<{ cspViolations: string[] }>({
  cspViolations: [
    async ({ page }, use) => {
      const violations: string[] = [];
      page.on("console", (msg) => {
        if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
      });
      await use(violations);
      expect(violations, "Violations de la politique CSP").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
