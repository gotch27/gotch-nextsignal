# NextSignal

NextSignal is a Next.js-first backend process framework.

It organizes backend behavior around named processes with explicit lifecycle hooks, result envelopes, mediator chaining, thin Next.js route wrappers, distributed and recurring background flows, and centralized configuration.

## Install

```bash
npm install @gotch/nextsignal
```

Next.js is an optional peer dependency. Install it in apps that use `@gotch/nextsignal/next`.

## Scaffold

After installing the package globally or running it with your package manager, you can scaffold a small Next.js starter:

```bash
npm exec --package=@gotch/nextsignal@alpha -- nextsignal create my-app
```

The starter includes a health route, process folders, app-owned services, adapter guidance, config examples, a worker entry, and `AGENTS.md` conventions.

## Documentation

Full documentation lives in the repository and is not shipped inside the npm package tarball:

- [Documentation Index](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/README.md)
- [Getting Started](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/getting-started.md)
- [Scaffold](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/guides/scaffold.md)
- [Process Lifecycle](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/concepts/process-lifecycle.md)
- [Result Envelopes](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/concepts/result-envelopes.md)
- [Mediator Chaining](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/concepts/mediator-chaining.md)
- [Next.js Routes](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/runtime/next-routes.md)
- [Configuration](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/concepts/configuration.md)
- [Adapters](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/infrastructure/adapters.md)
- [Background Workflows](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/runtime/background-workflows.md)
- [Recurring Processes](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/runtime/recurring-processes.md)
- [Durability And Background Reliability](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/infrastructure/durability.md)
- [Conventions](https://github.com/gotch27/gotch-nextsignal/blob/main/docs/guides/conventions.md)

## Process

```ts
import { businessProcess, ok, requireUser, value } from "@gotch/nextsignal";

export const createUser = businessProcess({
  name: "users.create",
  metadata: {
    description: "Creates a user record.",
    tags: ["users"],
    owner: "identity",
    version: "1.0.0"
  },
  auth: requireUser(),
  validate: () => ok(),
  async handle(ctx, input: { email: string; name: string }) {
    const user = await ctx.services.users.create(input);
    return value(user);
  }
});
```

## Validation

```ts
import { apiProcess, allowAnonymous, validateWith } from "@gotch/nextsignal";

export const registerUser = apiProcess({
  name: "users.register",
  auth: allowAnonymous(),
  validate: validateWith(RegisterUserSchema),
  handle(ctx, input) {
    return ctx.mediator.dispatch("users.create", input);
  }
});
```

The schema validation adapter supports common `safeParse`, `parse`, Standard Schema, and custom validator function shapes without making one schema library a framework dependency.

## Next.js Route

```ts
import { createNextRoute } from "@gotch/nextsignal/next";
import { app } from "@/nextsignal/app";

export const runtime = "nodejs";
export const POST = createNextRoute(app, "users.register");
```

## Background Worker

```ts
import { createBackgroundHost } from "@gotch/nextsignal/worker";
import { app } from "./nextsignal/app";

await createBackgroundHost(app).start();
```

`createWorkerHost(app)` remains available when an app only wants distributed queue consumers.

## Recurring Process

```ts
import { interval, recurringProcess } from "@gotch/nextsignal";

export const pruneLogs = recurringProcess({
  name: "maintenance.pruneLogs",
  schedule: interval({ everyMs: 60_000 }),
  overlap: "skip",
  handle(ctx) {
    return ctx.mediator.dispatch("maintenance.pruneLogsBusiness");
  }
});
```

## Status

This package is pre-1.0 and published as a public alpha.
