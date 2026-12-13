import { createRoot } from "react-dom/client";
import App from "./app/App";
import { syncSimulatedErrorsFromUrl } from "./data/mockDb";
import { initMonitoring } from "./lib/monitoring";
import "./index.css";

if (import.meta.env.MODE !== "artifact") void import("@fontsource-variable/inter");

syncSimulatedErrorsFromUrl(window.location.search);
void initMonitoring();

createRoot(document.getElementById("root")!).render(<App />);
