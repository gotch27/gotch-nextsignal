# Introduction

NextSignal is a Next.js-first backend process framework for TypeScript applications.

It gives backend code a consistent shape without taking ownership of your database, ORM, auth provider, queue, scheduler, logger, or external services.

## What NextSignal Provides

NextSignal focuses on the application lifecycle:

- named API, business, distributed, and recurring processes
- explicit `auth`, `validate`, and `handle` hooks for user-triggered work
- result envelopes instead of ad hoc response shapes
- mediator dispatch for process chaining
- thin Next.js route wrappers
- queue-backed distributed process contracts
- recurring process contracts
- a background host for worker and scheduler runtimes
- configuration providers
- adapter contracts for auth, logging, validation, queues, and schedulers

## What NextSignal Does Not Own

NextSignal is intentionally database and infrastructure agnostic.

Your app owns:

- database choice
- ORM choice
- migration strategy
- auth provider
- queue implementation
- scheduler implementation
- email/SMS/push providers
- logging backend
- hosting and deployment topology

NextSignal should sit above those choices and coordinate them through adapters and services.

## Design Goal

The goal is not to copy a C# framework one-to-one.

The goal is to preserve the parts that are valuable in TypeScript and Next.js:

- clear process lifecycle
- predictable result contracts
- mediator-style orchestration
- route wrappers that stay thin
- background workflows that can use real infrastructure
- helpers for validation, auth, logging, configuration, and scheduling

## Package Shape

The npm package includes:

- framework runtime exports
- Next.js route helper exports
- worker host exports
- scaffold CLI
- starter template

The full documentation lives in the repository under `docs/`, not inside the npm package tarball.
