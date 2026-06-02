# Durability And Background Reliability

NextSignal keeps durable infrastructure behavior in adapters and app code, not in framework core.

## Boundary Rules

Framework core owns:

- process lifecycle
- result envelopes
- dispatch shape
- route wrapper shape
- worker and scheduler host contracts
- context metadata

Adapters own:

- retries
- locks
- polling
- visibility timeouts
- dead letters
- scheduler timing
- distributed lock behavior
- provider-specific connection lifecycle

Processes own:

- business intent
- idempotency choices
- lifecycle hook decisions
- mediator orchestration
- expected fault results

Apps own:

- database
- ORM
- external providers
- queue implementation
- scheduler implementation
- deployment topology

## Production Queue Adapters

Queue adapters should be swappable.

Good candidates:

- pg-boss
- BullMQ
- SQS
- Postgres table queue

The framework should not care which one you choose.

## Production Scheduler Adapters

Scheduler adapters should also be swappable.

Options include:

- process-local interval adapter
- database-backed scheduler
- external cron that calls `app.runScheduledProcess`
- queue-backed delayed jobs

## Idempotency

Distributed processes should be idempotent where possible.

Real queues can deliver messages more than once. Retried jobs can run after partial failure. Scheduler jobs can overlap if locks fail or are misconfigured.

Design background work so duplicate execution is safe or detectable.

## Why This Matters

This boundary keeps NextSignal useful across different apps:

- simple apps can stay simple
- production apps can use real infrastructure
- teams can replace adapters without rewriting processes
- core can stay small and understandable
