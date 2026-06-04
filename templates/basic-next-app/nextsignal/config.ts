import nextEnv from "@next/env";
import { createConfig, envConfigProvider, jsonConfigProvider } from "@gotch/nextsignal";

const { loadEnvConfig } = nextEnv;

// Load root .env files for runtimes that do not run inside Next.js, such as
// `npm run worker`, ORM config files, and one-off scripts.
loadEnvConfig(process.cwd());

// Configuration is intentionally app-owned. This starter loads committed JSON
// defaults first, then overlays process.env values prefixed with NEXTSIGNAL_.
//
// Example:
// NEXTSIGNAL_LOGGING__LEVEL=debug maps to config path `logging.level`.
export const config = createConfig({
  providers: [
    jsonConfigProvider("config/default.json"),
    envConfigProvider({ prefix: "NEXTSIGNAL_" })
  ]
});
