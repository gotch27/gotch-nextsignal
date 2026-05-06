# Next.js Routes

NextSignal route handlers should be thin.

```ts
import { createNextRoute } from "@gotch/nextsignal/next";
import { app } from "@/nextsignal/app";

export const runtime = "nodejs";
export const POST = createNextRoute(app, "users.register");
```

## What `createNextRoute` Does

`createNextRoute`:

- verifies the target process is an API process
- binds request input
- adds request context to the process context
- dispatches the process
- converts the result envelope to an HTTP response

## Input Binding

The route wrapper merges:

- route params
- query string values
- JSON body fields
- text body as `{ body: string }`

Example:

```txt
POST /api/users/register?invite=abc
Content-Type: application/json

{
  "email": "ada@example.com"
}
```

Process input becomes:

```ts
{
  invite: "abc",
  email: "ada@example.com"
}
```

## Request Context

The incoming request is also available through:

```ts
ctx.request
```

It includes:

- `method`
- `url`
- `headers`

This is useful for auth and logging adapters.

Auth headers should not be mixed into process input. Keep process input focused on business data and let auth adapters read `ctx.request.headers`.

## Runtime

Use Node runtime for routes that depend on Node APIs, adapters, queues, or server-only libraries:

```ts
export const runtime = "nodejs";
```

## Route Organization

Prefer resource-level routes:

```txt
app/api/users/route.ts
app/api/approvals/route.ts
app/api/notifications/route.ts
```

For simple action routes, nested folders are fine:

```txt
app/api/health/route.ts
```

Keep the route file as a wrapper, not as the place where business logic grows.
