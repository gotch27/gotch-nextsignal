# Recurring Processes

Recurring processes model scheduled background work.

They run through the scheduler host and scheduler adapter.

## Basic Example

```ts
import { interval, recurringProcess } from "@gotch/nextsignal";

export const pruneLogs = recurringProcess({
  name: "maintenance.pruneLogs",
  schedule: interval({ everyMs: 60_000 }),
  overlap: "skip",
  async handle(ctx) {
    return ctx.mediator.dispatch("maintenance.pruneLogsBusiness");
  }
});
```

## Why Recurring Processes Do Not Use Auth And Validate

Recurring processes are not triggered by a user request and do not receive transport input.

They define:

- `schedule`
- optional `overlap`
- optional `shouldRun`
- `handle`

If they need business input, they should compute it from services or dispatch a business process.

## Overlap

Use `overlap: "skip"` when the next run should be skipped if the previous one is still running.

Use `overlap: "allow"` when concurrent runs are acceptable.

The scheduler adapter is responsible for enforcing this across your deployment environment.

## Manual Trigger

The runtime can execute a recurring process directly:

```ts
await app.runScheduledProcess("maintenance.pruneLogs", {
  trigger: "manual"
});
```

This is useful for:

- admin maintenance buttons
- smoke tests
- external cron systems
- one-off operational actions

## Scheduler Adapter Responsibility

The scheduler adapter owns:

- timers or cron parsing
- process registration
- process triggering
- distributed locks
- missed-run handling

The process owns the business meaning of the scheduled work.
