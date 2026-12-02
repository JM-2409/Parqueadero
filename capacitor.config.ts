import type { CapacitorConfig } from "@capacitor/cli";

const productionUrl = process.env.CAPACITOR_SERVER_URL?.trim();
const production = productionUrl ? new URL(productionUrl) : undefined;

if (production && production.protocol !== "https:") {
  throw new Error("CAPACITOR_SERVER_URL debe usar HTTPS.");
}

const config: CapacitorConfig = {
  appId: "com.nexopark.app",
  appName: "NexoPark",
  webDir: "capacitor-web",
  server: productionUrl
    ? {
        url: production.href,
        cleartext: false,
        allowNavigation: [production.hostname],
      }
    : undefined,
};

export default config;
