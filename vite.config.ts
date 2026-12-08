import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    // Écoute locale par défaut : définir VITE_HOST=0.0.0.0 pour exposer le serveur au réseau.
    host: process.env.VITE_HOST ?? "localhost",
    port: 8080,
  },
  preview: {
    host: process.env.VITE_HOST ?? "localhost",
    port: 4173,
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // Recharts (≈ 160 ko gzip) n'est chargé que par les pages qui affichent des graphiques :
    // on le laisse hors de manualChunks pour qu'il ne soit jamais préchargé au démarrage.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router"],
          query: ["@tanstack/react-query"],
        },
      },
    },
  },
}));
