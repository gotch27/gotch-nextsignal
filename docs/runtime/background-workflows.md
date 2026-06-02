# Background Workflows

NextSignal supports distributed process execution through queue adapters and worker hosts.

## Distributed Process Flow

A distributed process has a foreground phase and a worker phase.

Foreground:

- auth
- validate
- handle
- map to transient worker payload
- publish to queue

Worker:

- receive queue message
- run `work`
- return result envelope

## Worker Host

```ts
import { createBackgroundHost } from "@gotch/nextsignal/worker";
import { app } from "./nextsignal/app";

await createBackgroundHost(app).start();
```

`createBackgroundHost` starts both:

- distributed worker subscriptions
- recurring scheduler registrations

You can also use:

```ts
createWorkerHost(app)
createSchedulerHost(app)
```

Use those when a runtime should run only one side.

## Separate Runtime

Background work should run in a separate Node runtime from the Next.js request server.

Common commands:

```bash
npm run worker
```

or in production:

```bash
node dist/worker/index.js
```

## Queue Adapter Responsibility

The queue adapter owns durable execution behavior:

- retries
- locks
- dead letters
- duplicate delivery behavior
- visibility timeouts
- subscription lifecycle

Processes should be idempotent where possible because real distributed systems may deliver messages more than once.

## No In-Memory Queue In Core

NextSignal core does not ship a production queue.

Use an app-owned adapter for:

- pg-boss
- BullMQ
- SQS
- a Postgres table queue
- any queue your app already uses
