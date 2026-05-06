# Process Lifecycle

Processes are the main unit of backend behavior in NextSignal.

There are four process kinds:

- `api`
- `business`
- `distributed`
- `recurring`

## API And Business Processes

API and business processes use the same lifecycle:

```ts
{
  name: "resource.action",
  auth(ctx, input) {},
  validate(ctx, input) {},
  handle(ctx, input) {}
}
```

Every API, business, and distributed process should explicitly define all three hooks. If a hook has nothing to do, return `ok()`.

```ts
import { businessProcess, ok, value } from "@gotch/nextsignal";

export const createUserBusiness = businessProcess({
  name: "users.createBusiness",
  auth: () => ok(),
  validate: () => ok(),
  async handle(ctx, input: { email: string }) {
    return value(await ctx.services.users.create(input));
  }
});
```

## Auth Hook

The `auth` hook answers whether the process may run.

Use it for:

- anonymous/public access
- require-user checks
- role checks
- tenant checks
- resource-level permissions

Do not use it to mutate state.

## Validate Hook

The `validate` hook answers whether the input shape is acceptable.

Use it for:

- Zod schemas
- Standard Schema validators
- custom validator functions
- simple no-op validation with `ok()`

Keep transport concerns out of validation. Auth headers should be read through `ctx.request` by auth adapters, not mixed into process input.

## Handle Hook

The `handle` hook performs the work.

It may:

- call services
- dispatch other processes through `ctx.mediator`
- log through `ctx.logger`
- read config through `ctx.config`
- enqueue distributed work by dispatching a distributed process

It should return `Result<T>`.

## Distributed Processes

Distributed processes split foreground mapping from worker execution:

- `auth`
- `validate`
- `handle`
- `map`
- `work`

The foreground dispatch validates and queues work. The worker later runs the `work` function using a queue adapter.

## Recurring Processes

Recurring processes are scheduler-triggered and do not use `auth` or `validate`.

```ts
import { interval, recurringProcess } from "@gotch/nextsignal";

export const scanPendingRequests = recurringProcess({
  name: "reminders.scanPendingRequests",
  schedule: interval({ everyMs: 60_000 }),
  overlap: "skip",
  async handle(ctx) {
    return ctx.mediator.dispatch("reminders.scanBusiness");
  }
});
```

They may define:

- `schedule`
- `overlap`
- `shouldRun`
- `handle`

## Naming

Use stable, domain-oriented process names:

- `users.register`
- `users.createBusiness`
- `approvals.decide`
- `notifications.requestCreated`
- `reminders.scanPendingRequests`

Process names are part of your app’s internal contract. Treat them with the same care as route names or queue topics.
