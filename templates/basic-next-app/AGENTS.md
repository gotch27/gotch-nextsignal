# NextSignal App Agent Guide

This is a Next.js app built with `@gotch/nextsignal`. Keep backend behavior in named processes, route files thin, and infrastructure details behind app-owned adapters and services.

## Commands

- Install dependencies: `npm install`
- Start dev server: `npm run dev`
- Type-check: `npm run check`
- Build: `npm run build`
- Start production server after build: `npm run start`
- Start background host: `npm run worker`

There is no test script in this starter yet. If you add tests, add the script to `package.json` and document it here.

## Project Map

- `app/api/**/route.ts`: thin Next.js route handlers.
- `nextsignal/app.ts`: `createNextSignalApp` composition root.
- `nextsignal/config.ts`: configuration provider wiring.
- `nextsignal/schemas.ts`: shared input schemas.
- `nextsignal/processes/api/`: route-facing API processes.
- `nextsignal/processes/business/`: reusable business processes.
- `nextsignal/processes/distributed/`: add for queue-backed work.
- `nextsignal/processes/recurring/`: add for scheduled work.
- `nextsignal/services/`: app-owned data and provider boundary.
- `nextsignal/adapters/`: auth, logging, validation, queue, and scheduler adapters.
- `worker/index.ts`: separate Node background host.
- `config/default.json`: committed defaults.
- `.env.local`: local development overrides.
- `.env.production.local.example`: production-style local examples.

## Process Rules

- API, business, and distributed processes define `auth`, `validate`, and `handle`.
- Return `ok()` from no-op hooks.
- Recurring processes define `schedule`, optional `overlap`, optional `shouldRun`, and `handle`.
- Use stable names such as `users.register`, `users.createBusiness`, or `maintenance.pruneLogs`.
- Keep process files focused on lifecycle, orchestration, and result envelopes.
- Call app dependencies through `ctx.services`, `ctx.config`, `ctx.auth`, `ctx.validate`, and `ctx.mediator`.

## Route Rules

- Keep route handlers to imports, `runtime`, and `createNextRoute`.
- Do not put business logic, validation logic, database calls, or auth provider calls in route files.
- Auth adapters can read headers through `ctx.request`; do not treat auth headers as process input.

## Services And Adapters

- Put repositories, SDK clients, mailers, storage, and external API clients in `nextsignal/services`.
- Keep provider-specific auth, logger, validation, queue, and scheduler behavior in `nextsignal/adapters`.
- Do not import database clients, provider SDKs, queues, or mailers directly into process files unless the app intentionally made that module the service boundary.

## Results

- Return `value(data)` or `ok()` for success.
- Return `validationFail`, `authFail`, `forbidden`, `notFound`, or `fail` for expected outcomes.
- Throw only for unexpected system failures, or convert them to `systemFail(error)`.
- Use `forwardFault(result)` when forwarding a failed mediator result.

## Configuration

- Add safe defaults to `config/default.json`.
- Add local overrides to root `.env.local`.
- Add production-style examples to root `.env.production.local.example`.
- Use `NEXTSIGNAL_` env names and double underscores for nested paths, such as `NEXTSIGNAL_LOGGING__LEVEL`.
- Keep `loadEnvConfig(process.cwd())` in `nextsignal/config.ts` so workers load the same root env files as Next.js.
- Do not scatter `process.env` reads through process files.

## Framework Docs

- Scaffold guide: https://github.com/gotch27/gotch-nextsignal/blob/main/docs/guides/scaffold.md
- Conventions: https://github.com/gotch27/gotch-nextsignal/blob/main/docs/guides/conventions.md
- Process lifecycle: https://github.com/gotch27/gotch-nextsignal/blob/main/docs/concepts/process-lifecycle.md
- Result envelopes: https://github.com/gotch27/gotch-nextsignal/blob/main/docs/concepts/result-envelopes.md
- Background workflows: https://github.com/gotch27/gotch-nextsignal/blob/main/docs/runtime/background-workflows.md
