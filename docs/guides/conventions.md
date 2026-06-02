# Conventions

These conventions keep NextSignal apps consistent as they grow.

## Explicit Hooks

Every API, business, and distributed process should define:

- `auth`
- `validate`
- `handle`

If a hook has nothing to do:

```ts
auth: () => ok()
validate: () => ok()
```

## Extract Long Handles

Inline `handle` is fine for short flows.

If it grows past roughly 10 lines, extract it below the process definition:

```ts
export const createInvite = apiProcess({
  name: "invites.create",
  auth: requireRole("admin"),
  validate: validateWith(createInviteSchema),
  handle: createInviteHandle
});

async function createInviteHandle(ctx: AppContext, input: CreateInviteInput) {
  // Orchestration goes here.
}
```

## Use `forwardFault`

When forwarding a failed mediator result, use:

```ts
if (!result.ok) return forwardFault(result);
```

This preserves the original fault envelope and keeps TypeScript happy.

## Keep Routes Thin

Route files should mostly look like this:

```ts
export const runtime = "nodejs";
export const POST = createNextRoute(app, "resource.action");
```

Business logic belongs in processes and services.

## Keep Services Boring

Services should expose data and provider capabilities.

Processes should decide how those capabilities are orchestrated.

## Folder Layout

Recommended:

```txt
nextsignal/
  adapters/
  processes/
    api/
    business/
    distributed/
    recurring/
  services/
  app.ts
  config.ts
  schemas.ts
```

Add `distributed` and `recurring` folders only when the app needs them.

## Metadata

Use process metadata for docs and tooling:

```ts
metadata: {
  description: "Approves a request.",
  tags: ["approvals"],
  owner: "operations",
  version: "0.1.0"
}
```

This can later power process maps, dashboards, or generated docs.
