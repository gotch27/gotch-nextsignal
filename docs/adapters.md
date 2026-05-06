# Adapters

Adapters connect NextSignal lifecycle contracts to real infrastructure.

They are app-owned.

## Adapter Types

NextSignal supports adapters for:

- logging
- auth
- validation
- queue
- scheduler

```ts
export const adapters = {
  logger,
  auth,
  validation,
  queue,
  scheduler
};
```

## Logger

The logger adapter receives structured log entries:

```ts
export const logger = {
  info(entry) {},
  warn(entry) {},
  error(entry) {},
  debug(entry) {}
};
```

Use it to connect:

- console logs
- pino
- OpenTelemetry
- Datadog
- file logs
- cloud logging providers

## Auth

The auth adapter resolves the current user and role checks.

It may read:

- headers
- cookies
- sessions
- JWTs
- database users
- provider SDKs

## Validation

Validation adapters translate schema library results into NextSignal result envelopes.

The default adapter supports common schema shapes and keeps Zod optional.

## Queue

Queue adapters publish and subscribe to distributed process messages.

They own:

- enqueue behavior
- worker subscription
- retries
- locks
- dead letters
- polling or push semantics

## Scheduler

Scheduler adapters register recurring processes.

They own:

- interval/cron implementation
- locks
- missed-run behavior
- overlap policy
- process triggering

## Keep Adapters Thin

Adapters should adapt infrastructure to framework contracts. They should not hide large business flows.

If behavior has business meaning, put it in a process or service.
