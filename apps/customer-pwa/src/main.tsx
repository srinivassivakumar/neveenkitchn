import React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { registerSW } from "virtual:pwa-register";
import { Watermark } from "@nk/ui";

// Check for a new version every minute and reload into it automatically (autoUpdate), so phones
// never keep showing an old copy from the offline cache.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (registration) setInterval(() => void registration.update(), 60_000);
  },
});
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Watermark />
    <App />
  </React.StrictMode>,
);
