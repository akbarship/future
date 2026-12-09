import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initTelegram } from "./lib/tg";
import { drawCard } from "./lib/shareCard";
import "./styles.css";

initTelegram();
createRoot(document.getElementById("root")!).render(<App />);

// Local testing hook: lets the browser console render a story card. Harmless in production.
if (new URLSearchParams(location.search).has("dev")) {
  Object.assign(window, { __drawCard: drawCard });
}
