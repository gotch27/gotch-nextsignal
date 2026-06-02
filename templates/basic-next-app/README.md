# __NEXTSIGNAL_APP_NAME__

Generated with the NextSignal basic Next.js scaffold.

## Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Worker

This starter does not configure a real queue or recurring scheduler yet, but the worker entry is present so you know where production background runtime code belongs.

```bash
npm run worker
```

## Shape

- `nextsignal/app.ts` is the composition root.
- `nextsignal/processes` contains API and business processes.
- `nextsignal/adapters` contains auth, logger, queue, scheduler, and validation wiring.
- `nextsignal/services` is the app-owned service/data-access boundary.
- `config/default.json` contains safe configuration defaults.
- `.env.local` contains local development overrides.
- `.env.production.local.example` shows production-style values for local simulation.
