import { useState } from "react";
import { createBrowserRouter, createMemoryRouter, RouterProvider } from "react-router";
import { AppProviders, createQueryClient } from "./providers";
import { routes } from "./routes";

// Build « artifact » (aperçu dans Claude) : la page est servie dans un cadre qui ne transmet pas
// les chemins d'URL, la navigation reste donc en mémoire.
const router =
  import.meta.env.VITE_ROUTER === "memory" ? createMemoryRouter(routes) : createBrowserRouter(routes);

export default function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
