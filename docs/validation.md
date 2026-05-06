# Validation

NextSignal validation is adapter-based.

The framework does not depend on Zod, but the scaffold uses Zod because it is common in Next.js apps.

## Adapter

```ts
import { createSchemaValidationAdapter } from "@gotch/nextsignal";

export const adapters = {
  validation: createSchemaValidationAdapter()
};
```

## `validateWith`

Use `validateWith(schema)` in process definitions:

```ts
import { apiProcess, validateWith } from "@gotch/nextsignal";
import { createUserSchema } from "@/nextsignal/schemas";

export const createUser = apiProcess({
  name: "users.create",
  auth: requireUser(),
  validate: validateWith(createUserSchema),
  async handle(ctx, input) {
    // input was validated by the configured adapter
  }
});
```

## Supported Schema Shapes

The default schema validation adapter supports:

- `safeParse(input)`
- `parse(input)`
- Standard Schema `~standard.validate(input)`
- custom validator functions

## No-Op Validation

Processes should still define `validate`.

If there is nothing to validate:

```ts
validate: () => ok()
```

This keeps process shape consistent.

## What To Validate

Validate process input:

- body fields
- query values
- route params
- command payloads

Do not validate auth headers as process input. Auth providers and auth adapters own that concern.
