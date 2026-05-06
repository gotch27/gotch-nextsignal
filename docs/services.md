# Services

Services are the app-owned data and integration boundary.

NextSignal does not know your database, ORM, external APIs, or providers. Processes receive services through `ctx.services`.

## Example

```ts
export const services = {
  users: {
    async create(input: CreateUserInput) {
      return db.insert(users).values(input).returning();
    },
    async findById(id: string) {
      return db.query.users.findFirst({ where: eq(users.id, id) });
    }
  }
};
```

Then:

```ts
export const createUserBusiness = businessProcess<CreateUserInput, User, AppServices>({
  name: "users.createBusiness",
  auth: () => ok(),
  validate: validateWith(createUserSchema),
  async handle(ctx, input) {
    return value(await ctx.services.users.create(input));
  }
});
```

## Services Vs Processes

Services are not processes.

Services should be boring capabilities:

- read/write data
- call providers
- send email
- write files
- inspect queues
- query external APIs

Processes own lifecycle and orchestration:

- auth
- validation
- mediator chaining
- result envelopes
- business flow decisions
- distributed/recurring orchestration

## Database And ORM Freedom

You can use:

- Drizzle
- Prisma
- Kysely
- raw SQL
- MongoDB
- Redis
- no database

The framework should not be affected. Only your services and adapters change.
