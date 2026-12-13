// Applique le thème avant le premier affichage (évite un flash clair en mode sombre).
// Fichier à part, chargé de façon bloquante : la politique CSP n'autorise aucun script en ligne.
try {
  var t = localStorage.getItem("learnhub-demo:theme") || "system";
  var dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.add(dark ? "dark" : "light");
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
} catch (e) {}
