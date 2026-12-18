import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.naveenskitchen.owner",
  appName: "Naveen's Kitchen",
  webDir: "dist",
  backgroundColor: "#fcf5ea",
  android: { allowMixedContent: false, adjustMarginsForEdgeToEdge: "force" },
};

export default config;
