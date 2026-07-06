import { describe, expect, it, vi } from "vitest";
import {
  businessProcess,
  createConfig,
  createNextSignalApp,
  fail,
  objectConfigProvider,
  ok,
  systemFail,
  validationFail,
  value,
  type LoggerAdapter
} from "../src";

describe("process runtime", () => {
  it("rejects duplicate process names at app creation", () => {
    const one = businessProcess({
      name: "users.create",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    });

    const two = businessProcess({
      name: "users.create",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    });

    expect(() =>
      createNextSignalApp({
        processes: [one, two],
        services: {}
      })
    ).toThrow("Duplicate process name registered: users.create");
  });

  it("rejects missing process names at app creation", () => {
    const unnamed = businessProcess({
      name: "",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    });

    expect(() =>
      createNextSignalApp({
        processes: [unnamed],
        services: {}
      })
    ).toThrow("Registered process is missing a name.");
  });

  it("rejects missing lifecycle hooks at app creation", () => {
    const missingAuth = {
      name: "users.incomplete",
      kind: "business",
      validate: () => ok(),
      handle() {
        return ok();
      }
    } as any;

    expect(() =>
      createNextSignalApp({
        processes: [missingAuth],
        services: {}
      })
    ).toThrow('Process "users.incomplete" is missing auth.');
  });

  it("rejects unknown process kinds at app creation", () => {
    const process = {
      name: "users.typo",
      kind: "buisness",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    } as any;

    expect(() =>
      createNextSignalApp({
        processes: [process],
        services: {}
      })
    ).toThrow('Process "users.typo" has an unknown kind: buisness.');
  });

  it("runs auth, validate, and handle in order", async () => {
    const calls: string[] = [];

    const process = businessProcess<{ userId: string }, string>({
      name: "users.load",
      auth() {
        calls.push("auth");
        return ok();
      },
      validate() {
        calls.push("validate");
        return ok();
      },
      handle() {
        calls.push("handle");
        return value("loaded");
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const result = await app.dispatch("users.load", { userId: "user_1" });

    expect(calls).toEqual(["auth", "validate", "handle"]);
    expect(result).toMatchObject({
      ok: true,
      data: "loaded",
      meta: {
        kind: "success",
        process: "users.load"
      }
    });
    expect(result.meta.correlationId).toEqual(expect.any(String));
  });

  it("allows explicit no-op auth and validate hooks", async () => {
    const process = businessProcess({
      name: "health.check",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const result = await app.dispatch("health.check");

    expect(result.ok).toBe(true);
  });

  it("short-circuits when auth fails", async () => {
    const handle = vi.fn();
    const validate = vi.fn();
    const process = businessProcess({
      name: "admin.only",
      auth() {
        return fail("No access.");
      },
      validate: validate,
      handle: handle
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const result = await app.dispatch("admin.only");

    expect(result).toMatchObject({
      ok: false,
      meta: {
        kind: "business",
        process: "admin.only"
      }
    });
    expect(validate).not.toHaveBeenCalled();
    expect(handle).not.toHaveBeenCalled();
  });

  it("short-circuits when validation fails", async () => {
    const handle = vi.fn();
    const process = businessProcess({
      name: "users.validate",
      auth: () => ok(),
      validate() {
        return validationFail("Invalid input.");
      },
      handle: handle
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const result = await app.dispatch("users.validate");

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Invalid input." }],
      meta: {
        kind: "validation",
        process: "users.validate"
      }
    });
    expect(handle).not.toHaveBeenCalled();
  });

  it("converts thrown errors into system faults and logs them", async () => {
    const logger = createMemoryLogger();
    const error = new Error("Database unavailable.");
    const process = businessProcess({
      name: "users.explode",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        throw error;
      }
    });

    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { logger }
    });

    const result = await app.dispatch("users.explode");

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Database unavailable.", details: error }],
      meta: {
        kind: "system",
        process: "users.explode"
      }
    });
    expect(logger.entries.error).toHaveLength(1);
    expect(logger.entries.error[0]).toMatchObject({
      message: "Process failed with system error.",
      process: "users.explode",
      error
    });
  });

  it("returns a system fault for missing process dispatch", async () => {
    const app = createNextSignalApp({ processes: [], services: {} });
    const result = await app.dispatch("missing.process");

    expect(result).toMatchObject(systemFail(new Error("Process not registered: missing.process")));
  });

  it("chains processes through the mediator and preserves correlation metadata", async () => {
    const child = businessProcess<{ name: string }, { id: string; name: string }>({
      name: "users.create",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx, input) {
        expect(ctx.metadata.callerProcessName).toBe("users.register");
        expect(ctx.metadata.executionStack).toEqual(["users.register", "users.create"]);
        return value({ id: "user_1", name: input.name });
      }
    });

    const parent = businessProcess<{ name: string }, unknown>({
      name: "users.register",
      auth: () => ok(),
      validate: () => ok(),
      async handle(ctx, input) {
        const childResult = await ctx.mediator.dispatch("users.create", input);
        expect(childResult.meta.correlationId).toBe(ctx.metadata.correlationId);
        return childResult;
      }
    });

    const app = createNextSignalApp({ processes: [parent, child], services: {} });
    const result = await app.dispatch("users.register", { name: "Ada" }, { correlationId: "corr_123" });

    expect(result).toMatchObject({
      ok: true,
      data: { id: "user_1", name: "Ada" },
      meta: {
        correlationId: "corr_123",
        process: "users.register"
      }
    });
  });

  it("loads configuration once and exposes it through context", async () => {
    let loadCount = 0;
    const config = createConfig({
      providers: [
        {
          name: "counted",
          load() {
            loadCount += 1;
            return { email: { sender: "hello@nextsignal.local" } };
          }
        }
      ]
    });

    const process = businessProcess({
      name: "email.sender",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx) {
        return value(ctx.config.require("email.sender"));
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {}, config });

    await expect(app.dispatch("email.sender")).resolves.toMatchObject({
      ok: true,
      data: "hello@nextsignal.local"
    });
    await app.dispatch("email.sender");

    expect(loadCount).toBe(1);
  });

  it("uses the configured validation adapter through ctx.validate", async () => {
    const validation = {
      validate: vi.fn(() => validationFail("Adapter says no."))
    };

    const process = businessProcess({
      name: "users.validateWithAdapter",
      auth: () => ok(),
      validate(ctx, input) {
        return ctx.validate("schema", input);
      },
      handle() {
        return ok();
      }
    });

    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { validation }
    });

    const result = await app.dispatch("users.validateWithAdapter", { email: "" });

    expect(validation.validate).toHaveBeenCalledWith("schema", { email: "" });
    expect(result.meta.kind).toBe("validation");
  });
});

function createMemoryLogger(): LoggerAdapter & {
  entries: {
    debug: unknown[];
    info: unknown[];
    warn: unknown[];
    error: unknown[];
  };
} {
  const entries = {
    debug: [] as unknown[],
    info: [] as unknown[],
    warn: [] as unknown[],
    error: [] as unknown[]
  };

  return {
    entries,
    debug(entry) {
      entries.debug.push(entry);
    },
    info(entry) {
      entries.info.push(entry);
    },
    warn(entry) {
      entries.warn.push(entry);
    },
    error(entry) {
      entries.error.push(entry);
    }
  };
}
