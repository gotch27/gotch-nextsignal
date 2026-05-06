# Auth

NextSignal does not ship a real auth provider.

Instead, it defines an auth adapter contract and process hooks that use it.

## Adapter

```ts
import type { AuthAdapter } from "@gotch/nextsignal";

export const authAdapter: AuthAdapter<User> = {
  currentUser(ctx) {
    // Read ctx.request, cookies, headers, sessions, or tokens.
  },
  requireUser(ctx) {
    // Return value(user) or authFail().
  },
  hasRole(ctx, role) {
    // Return true or false.
  }
};
```

## Built-In Hooks

```ts
import { allowAnonymous, requireUser, requireRole, requireAnyRole } from "@gotch/nextsignal";
```

Examples:

```ts
auth: allowAnonymous()
auth: requireUser()
auth: requireRole("admin")
auth: requireAnyRole(["manager", "admin"])
```

## Request Headers

`createNextRoute` passes request context to processes:

```ts
ctx.request?.headers
```

This allows auth adapters to read headers without polluting process input.

The scaffold uses development headers:

```txt
x-nextsignal-user-id
x-nextsignal-user-name
x-nextsignal-role
```

Replace this with real auth before production.

## Auth Hook Responsibility

The auth hook should answer:

```txt
May this caller run this process?
```

It should not:

- mutate business state
- perform validation
- run the main business action
- hide database writes that belong in services or processes

## Resource-Level Authorization

For authorization that depends on process input, write a custom hook:

```ts
auth: async (ctx, input) => {
  const user = await ctx.auth.currentUser?.(ctx);
  if (!user) return authFail();

  const allowed = await ctx.services.permissions.canEdit(user.id, input.documentId);
  return allowed ? ok() : forbidden();
}
```
