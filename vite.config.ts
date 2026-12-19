import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { componentTagger } from "lovable-tagger";
import csp from "./security/csp.json" with { type: "json" };

// https://vitejs.dev/config/
// Mode « artifact » : build autonome servi depuis un sous-chemin (aperçu dans Claude, hébergement statique).
const artifactHead = `
    <meta name="claude:search" content="LearnHub est une démonstration interactive de plateforme de formation en ligne. On y parcourt un catalogue de cours, on suit des leçons vidéo, des lectures et des quiz, et on bascule entre les vues apprenant, formateur et administrateur. Interface claire de type tableau de bord, en français, avec données fictives." />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap" />`;

// Mode API réelle (VITE_API=http) : /api est relayé vers le backend, sur la même origine que le front
// (cookie de session SameSite=Lax, pas de CORS à configurer).
const apiProxy = { "/api": { target: process.env.VITE_API_PROXY ?? "http://localhost:8000" } };

// CSP de production (security/csp.json), appliquée par `vite preview` quand LH_PREVIEW_CSP=1 :
// les tests de bout en bout tournent ainsi sous la même politique que la production.
// LH_PREVIEW_MEDIA : origine du stockage des médias (s3rver en local) ; pas de Sentry en test.
function contentSecurityPolicy(media: string): string {
  return Object.entries(csp.directives)
    .map(([name, sources]) =>
      [name, ...sources.map((s) => s.replace("{media}", media).replace("{sentry}", "")).filter(Boolean)].join(
        " ",
      ),
    )
    .join("; ");
}
const previewHeaders: Record<string, string> =
  process.env.LH_PREVIEW_CSP === "1"
    ? { "Content-Security-Policy": contentSecurityPolicy(process.env.LH_PREVIEW_MEDIA ?? "") }
    : {};

export default defineConfig(({ mode }) => ({
  base: mode === "artifact" ? "./" : "/",
  server: {
    // Écoute locale par défaut : définir VITE_HOST=0.0.0.0 pour exposer le serveur au réseau.
    host: process.env.VITE_HOST ?? "localhost",
    port: 8080,
    proxy: apiProxy,
  },
  preview: {
    host: process.env.VITE_HOST ?? "localhost",
    port: 4173,
    proxy: apiProxy,
    headers: previewHeaders,
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    mode === "artifact" && {
      name: "learnhub-artifact-head",
      transformIndexHtml: (html: string) =>
        html
          .replace("<title>LearnHub - Démo LMS</title>", `<title>LearnHub - Démo LMS</title>${artifactHead}`)
          .replace("'Inter Variable'", "'Inter'"),
    },
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": `${import.meta.dirname}/src`,
    },
  },
  build: {
    // Recharts (≈ 160 ko gzip) n'est chargé que par les pages qui affichent des graphiques :
    // on le laisse hors de manualChunks pour qu'il ne soit jamais préchargé au démarrage.
    chunkSizeWarningLimit: 600,
    // Vite 8 (Rolldown) : `codeSplitting` remplace `manualChunks`, qui n'accepte plus d'objet.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: "query", test: /node_modules[\\/]@tanstack[\\/]/ },
          ],
        },
      },
    },
  },
}));
