# Configuration

NextSignal includes a small configuration API, but the app owns which configuration sources it uses.

## Basic Setup

```ts
import { createConfig, envConfigProvider, jsonConfigProvider } from "@gotch/nextsignal";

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
config/
  default.json
  .env.development.example
  .env.production.example
```

Do not commit real secret values.

Use examples to teach expected keys and shapes.
