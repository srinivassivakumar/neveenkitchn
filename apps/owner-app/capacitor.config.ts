import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.naveenskitchen.owner",
  appName: "Naveen's Kitchen",
  webDir: "dist",
  backgroundColor: "#fcf5ea",
  // The app lifts its own sheets above the keyboard, so the plugin must not also resize the window.
  plugins: { Keyboard: { resize: "none" } },
  android: { allowMixedContent: false, adjustMarginsForEdgeToEdge: "force" },
};

export default config;
