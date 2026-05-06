# Getting Started

## Install

```bash
pnpm add @gotch/nextsignal
```

For npm:

```bash
npm install @gotch/nextsignal
```

Next.js is an optional peer dependency. Install it in applications that use `@gotch/nextsignal/next`.

## Create An App With The Scaffold

```bash
pnpm dlx @gotch/nextsignal create my-app
```

For npm:

```bash
npm exec --package=@gotch/nextsignal@alpha -- nextsignal create my-app
```

Then:

```bash
cd my-app
pnpm install
pnpm dev
```

The scaffold gives you a runnable Next.js app with a health API process, a business process, adapter files, configuration examples, a service boundary, a worker entry, and `AGENTS.md` conventions.

## Manual Setup

If you want to wire an app by hand, create a composition root:

```ts
import { createNextSignalApp } from "@gotch/nextsignal";
import { processes } from "./processes";
import { services } from "./services";
import { adapters } from "./adapters";
import { config } from "./config";

export const app = createNextSignalApp({
  processes,
  services,
  adapters,
  config
});
```

Then expose API processes through Next.js routes:

```ts
import { createNextRoute } from "@gotch/nextsignal/next";
import { app } from "@/nextsignal/app";

export const runtime = "nodejs";
export const GET = createNextRoute(app, "health.check");
```

## Basic Process

```ts
import { businessProcess, ok, value } from "@gotch/nextsignal";

export const healthBusiness = businessProcess({
  name: "health.business",
  auth: () => ok(),
  validate: () => ok(),
  async handle(ctx, input: { appName: string }) {
    return value({
      status: "ok",
      appName: input.appName,
      checkedAt: new Date().toISOString()
    });
  }
});
```

## What To Build Next

After the scaffold works, the usual next steps are:

- replace dev auth with your real auth adapter
- replace console logger with your real logger
- add services for database access
- add Zod schemas for process validation
- add distributed processes when you have a real queue
- add recurring processes when you have a real scheduler or external cron trigger
