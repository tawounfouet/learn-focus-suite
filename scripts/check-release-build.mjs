/** La recette et la production ne peuvent être construites avec le backend fictif. */
if (process.env.VITE_API !== "http") {
  console.error("Build de release refusé : VITE_API=http est obligatoire.");
  process.exit(1);
}
