# Scaffold

The scaffold creates a small Next.js app that demonstrates the framework layout without forcing infrastructure choices.

## Command

```bash
pnpm dlx @gotch/nextsignal create my-app
```

With npm:

```bash
npm exec --package=@gotch/nextsignal@alpha -- nextsignal create my-app
```

## Generated Structure

```txt
app/
  api/
    health/
      route.ts
  layout.tsx
  page.tsx

config/
  default.json
  .env.development.example
  .env.production.example

nextsignal/
  adapters/
    auth.ts
    logger.ts
    queue.ts
    scheduler.ts
    index.ts
  processes/
    api/
      health.ts
    business/
      health.ts
    index.ts
  services/
    index.ts
  app.ts
  config.ts
  schemas.ts

worker/
  index.ts

AGENTS.md
README.md
package.json
tsconfig.json
next.config.ts
```

## Why This Shape

The scaffold is designed to teach boundaries:

- `app/api` is only HTTP routing
- `nextsignal/processes/api` is route-facing lifecycle code
- `nextsignal/processes/business` is reusable business behavior
- `nextsignal/services` is the app-owned data/integration layer
- `nextsignal/adapters` wires infrastructure into framework contracts
- `worker/index.ts` is the separate Node runtime for background work
- `config` keeps default and environment configuration visible

## Dependencies

The generated app uses:

- `next`
- `react`
- `react-dom`
- `typescript`
- `@gotch/nextsignal`
- `zod`
- `tsx`

Zod is included because validation is common and useful in new apps, but NextSignal itself does not depend on Zod.

## What The Starter Does

The starter includes:

- `GET /api/health`
- `health.check` API process
- `health.business` business process
- mediator chaining from API to business process
- Zod validation through `validateWith`
- dev-header auth adapter guidance
- console logger adapter
- queue and scheduler placeholder adapters
- default config provider
- worker host entry

## What The Starter Does Not Do

The starter does not add:

- a database
- an ORM
- a production auth provider
- a queue implementation
- a production scheduler
- an email provider

Those are app decisions and should be added through services and adapters.
