# Building Apps With Agents

NextSignal apps should be easy for coding agents to extend because the framework encourages explicit process names, predictable folders, typed inputs, and thin host boundaries.

## Recommended App Files

Every generated or hand-built NextSignal app should include an `AGENTS.md` file at the app root.

That file should describe:

- where API, business, distributed, and recurring processes live
- how route handlers call `createNextRoute`
- where app-owned services are defined
- which adapters own infrastructure concerns
- how results and expected faults should be returned

Keep app `AGENTS.md` files short. They should guide the agent working inside the app, not duplicate the full framework documentation.

## Documentation Links

Generated apps should link to framework docs instead of copying them:

- [Getting Started](../getting-started.md)
- [Process Lifecycle](../concepts/process-lifecycle.md)
- [Result Envelopes](../concepts/result-envelopes.md)
- [Mediator Chaining](../concepts/mediator-chaining.md)
- [Next.js Routes](../runtime/next-routes.md)
- [Adapters](../infrastructure/adapters.md)
- [Conventions](./conventions.md)

## Agent-Friendly Process Design

Prefer small named processes with explicit lifecycle hooks:

```ts
export const createThing = apiProcess({
  name: "things.create",
  auth: requireUser(),
  validate: validateWith(CreateThingSchema),
  handle: createThingHandle
});
```

When `handle` grows, extract it into a named function below the process definition. This gives agents a stable declaration to inspect and a focused implementation block to modify.

## What Agents Should Not Own

Agents should not move database, auth provider, queue, scheduler, or logger details into process definitions. Those choices belong in app-owned services and adapters.

Processes should stay focused on lifecycle, orchestration, result envelopes, and business intent.
