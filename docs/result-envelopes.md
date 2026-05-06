# Result Envelopes

NextSignal processes return result envelopes instead of throwing for expected outcomes.

```ts
type Result<T> = {
  ok: boolean;
  data?: T;
  errors: ResultError[];
  meta: ResultMeta;
};
```

## Success

Use `value(data)` when the process succeeds with data:

```ts
return value(user);
```

Use `ok()` when the process succeeds without data:

```ts
return ok();
```

Use `list(items)` when returning arrays:

```ts
return list(users);
```

## Expected Faults

Use fault helpers for expected non-success outcomes:

```ts
return validationFail("Email is invalid.");
return authFail("Authentication required.");
return forbidden("Admin role required.");
return notFound("User not found.");
return fail("Business rule failed.");
```

These are normal application outcomes. They should not usually be thrown.

## System Faults

Use `systemFail(error)` for unexpected failures:

```ts
try {
  return value(await ctx.services.users.create(input));
} catch (error) {
  return systemFail(error);
}
```

Unhandled exceptions inside process execution are also converted into system fault envelopes by the runtime.

## Forwarding Faults

When a process dispatches another process, the child process may return a fault with a different data type.

Use `forwardFault` to preserve the fault while satisfying the current process output type:

```ts
const user = await ctx.mediator.dispatch<CreateUserInput, User>("users.createBusiness", input);
if (!user.ok) return forwardFault(user);
if (!user.data) return systemFail(new Error("User process returned no data."));

return value({ user: user.data });
```

This is better than returning the child result directly because TypeScript can otherwise infer an incompatible success data type.

## HTTP Status Mapping

`createNextRoute` maps envelopes to HTTP statuses:

- success: `200`
- auth: `401`
- forbidden: `403`
- not found: `404`
- system: `500`
- validation and business faults: `400`

The response body remains the full result envelope.
