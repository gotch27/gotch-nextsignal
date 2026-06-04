# Configuration

NextSignal includes a small configuration API, but the app owns which configuration sources it uses.

## Basic Setup

Install `@next/env` when your app uses workers, scripts, ORM config files, or any other runtime outside Next.js routes:

```bash
npm install @next/env
```

```ts
import nextEnv from "@next/env";
import { createConfig, envConfigProvider, jsonConfigProvider } from "@gotch/nextsignal";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

export const config = createConfig({
  providers: [
    jsonConfigProvider("config/default.json"),
    envConfigProvider({ prefix: "NEXTSIGNAL_" })
  ]
});
```

## JSON Defaults

Use committed JSON files for safe defaults:

```json
{
  "app": {
    "name": "my-app",
    "environment": "development"
  },
  "logging": {
    "level": "info"
  }
}
```

## Environment Overlay

Environment variables can override config values:

```txt
NEXTSIGNAL_LOGGING__LEVEL=debug
```

This maps to:

```ts
config.get("logging.level")
```

Double underscores become dots.

## Env File Location

Next.js loads `.env` files from the project root, not from `config/`.

The scaffold uses:

```txt
.env.local
.env.production.local.example
config/
  default.json
```

Use `.env.local` for local development values.

Use `.env.production.local.example` to document production-style values. Copy it to `.env.production.local` only when you need to simulate production locally.

Do not use `.env.prod`; Next.js recognizes `.env.production` and `.env.production.local`.

## Load Order

Next.js checks environment values in this order and stops once it finds a value:

```txt
process.env
.env.$NODE_ENV.local
.env.local
.env.$NODE_ENV
.env
```

For `npm run dev`, `NODE_ENV` is `development`.

For `npm run build` and `npm run start`, `NODE_ENV` is `production`.

Because `.env.local` is loaded before `.env.production`, local values can override production defaults during a local production build. If you need local production simulation values to win, use `.env.production.local`.

## Workers And External Tools

Next.js loads root env files for Next.js routes, but worker processes, ORM config files, and standalone scripts run outside the Next.js runtime.

Keep this call in `nextsignal/config.ts` so `npm run worker` sees the same root env files:

```ts
loadEnvConfig(process.cwd());
```

For external tools such as Drizzle config files, load env files at the top of the tool config:

```ts
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());
```

## Reading Config

```ts
const appName = ctx.config.get("app.name", "nextsignal-app");
const databaseUrl = ctx.config.require<string>("database.url");
```

Use `get` for optional values with fallbacks.

Use `require` for values that must exist.

## Validation

You may pass a schema to `createConfig`:

```ts
export const config = createConfig({
  providers: [...],
  schema: ConfigSchema
});
```

The schema may expose `safeParse` or `parse`.

## Recommended Files

The scaffold uses:

```txt
.env.local
.env.production.local.example
config/
  default.json
```

Do not commit real secret values.

Use examples to teach expected keys and shapes. Put actual deployment secrets in your deployment platform.
