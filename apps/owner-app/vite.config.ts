import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  // "/" for the Capacitor APK; "/owner/" when the backend serves the owner web app.
  base: process.env.OWNER_BASE ?? "/",
  plugins: [react(), tailwindcss()],
  server: { port: 5174, proxy: { "/api": process.env.API_PROXY ?? "http://localhost:3000" } },
});
