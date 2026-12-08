import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import App from "./app/App";
import { syncSimulatedErrorsFromUrl } from "./data/mockDb";
import "./index.css";

syncSimulatedErrorsFromUrl(window.location.search);

createRoot(document.getElementById("root")!).render(<App />);
