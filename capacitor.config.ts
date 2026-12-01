import type { CapacitorConfig } from "@capacitor/cli";

const productionUrl = process.env.CAPACITOR_SERVER_URL?.trim();
const productionHost = productionUrl
  ? new URL(productionUrl).hostname
  : undefined;

const config: CapacitorConfig = {
  appId: "com.nexopark.app",
  appName: "NexoPark",
  webDir: "capacitor-web",
  server: productionUrl
    ? {
        url: productionUrl,
        cleartext: false,
        allowNavigation: productionHost ? [productionHost] : [],
      }
    : undefined,
};

export default config;
