import React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { Watermark } from "@nk/ui";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Watermark />
    <App />
  </React.StrictMode>,
);
