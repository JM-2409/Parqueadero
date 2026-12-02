import type { CapacitorConfig } from "@capacitor/cli";

const productionUrl =
  process.env.CAPACITOR_SERVER_URL?.trim() ||
  "https://parqueadero-three.vercel.app";
const production = new URL(productionUrl);

if (production.protocol !== "https:") {
  throw new Error("CAPACITOR_SERVER_URL debe usar HTTPS.");
}

const config: CapacitorConfig = {
  appId: "com.nexopark.app",
  appName: "NexoPark",
  webDir: "capacitor-web",
  server: {
    url: production.href,
    cleartext: false,
    allowNavigation: [production.hostname],
  },
};

export default config;
