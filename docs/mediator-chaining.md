# Mediator Chaining

The mediator lets one process dispatch another process by name.

```ts
const result = await ctx.mediator.dispatch<Input, Output>("process.name", input);
```

This keeps orchestration explicit while allowing each process to keep its own lifecycle.

## Why Use The Mediator

Use mediator chaining when:

- an API process should call reusable business logic
- a business flow should trigger another process
- a foreground process should enqueue distributed work
- a recurring process should dispatch business or distributed processes

## API To Business

```ts
export const registerUser = apiProcess({
  name: "users.register",
  auth: allowAnonymous(),
  validate: validateWith(registerUserSchema),
  async handle(ctx, input) {
    const user = await ctx.mediator.dispatch("users.createBusiness", input);
    if (!user.ok) return forwardFault(user);
    if (!user.data) return systemFail(new Error("User creation returned no data."));

    return value({ user: user.data });
  }
});
```

## Chaining Rules

Prefer:

- small API processes
- reusable business processes
- explicit fault forwarding
- clear names
- process-specific validation

Avoid:

- calling route handlers from processes
- hiding business behavior inside adapters
- using the mediator as a generic function registry for unrelated utilities
- swallowing fault results

## Correlation And Metadata

The runtime carries correlation metadata through mediator dispatch. This helps logs and worker messages stay connected to the original process chain.

Each process context includes:

- `ctx.metadata.processName`
- `ctx.metadata.processKind`
- `ctx.metadata.correlationId`
- `ctx.metadata.callerProcessName`
- `ctx.metadata.executionStack`
- `ctx.metadata.runtime`

Use this metadata in logs and diagnostics.
