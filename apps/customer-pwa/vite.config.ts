import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false, // registration is done in src/main.tsx so it can poll for updates
      includeAssets: ["favicon.png", "apple-touch-icon.png"],
      manifest: {
        name: "Naveen's Kitchen",
        short_name: "Naveen's",
        description: "See what's cooking today at Naveen's Kitchen",
        start_url: "/menu",
        scope: "/",
        display: "standalone",
        background_color: "#fcf5ea",
        theme_color: "#d2712c",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // A new version must take over as soon as it installs; otherwise phones keep showing the old
        // cached copy until every tab/app window is closed.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Never cache the API or the live stream; only the app shell.
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/owner/],
        runtimeCaching: [],
      },
    }),
  ],
  server: { proxy: { "/api": "http://localhost:3000" } },
});
