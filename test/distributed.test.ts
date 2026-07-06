import { describe, expect, it, vi } from "vitest";
import {
  businessProcess,
  createNextSignalApp,
  createSchemaValidationAdapter,
  distributedProcess,
  fail,
  ok,
  validationFail,
  value,
  type LoggerAdapter,
  type QueueAdapter,
  type QueueMessage,
  type QueueSubscription
} from "../src";
import { createWorkerHost } from "../src/worker";

describe("distributed workflow", () => {
  it("requires a queue adapter when distributed processes are registered", () => {
    const process = distributedProcess<void, unknown, Record<string, never>>({
      name: "users.registerDistributed",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work() {
        return ok();
      }
    });

    expect(() =>
      createNextSignalApp({
        processes: [process],
        services: {}
      })
    ).toThrow('Distributed process "users.registerDistributed" requires a queue adapter.');
  });

  it("publishes mapped transient payload after successful foreground execution", async () => {
    const queue = createMemoryQueue();
    const process = distributedProcess<
      { email: string; name: string },
      { id: string; email: string },
      { userId: string; email: string }
    >({
      name: "users.registerDistributed",
      auth: () => ok(),
      validate: () => ok(),
      handle(_ctx, input) {
        return value({ id: "user_1", email: input.email });
      },
      map(_ctx, _input, result) {
        return {
          userId: result.data!.id,
          email: result.data!.email
        };
      },
      work() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.dispatch(
      "users.registerDistributed",
      { email: "ada@example.com", name: "Ada" },
      { correlationId: "corr_123", callerProcessName: "users.register", executionStack: ["users.register"] }
    );

    expect(result).toMatchObject({
      ok: true,
      data: { id: "user_1", email: "ada@example.com" },
      meta: {
        correlationId: "corr_123",
        process: "users.registerDistributed"
      }
    });
    expect(queue.published).toHaveLength(1);
    expect(queue.published[0]).toMatchObject({
      process: "users.registerDistributed",
      payload: {
        userId: "user_1",
        email: "ada@example.com"
      },
      metadata: {
        correlationId: "corr_123",
        caller: "users.register",
        executionStack: ["users.register", "users.registerDistributed"]
      }
    });
    expect(queue.published[0]?.metadata.createdAt).toEqual(expect.any(String));
  });

  it("does not publish when auth fails", async () => {
    const queue = createMemoryQueue();
    const process = distributedProcess<void, void, Record<string, never>>({
      name: "secure.distributed",
      auth() {
        return fail("No access.");
      },
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.dispatch("secure.distributed");

    expect(result.meta.kind).toBe("business");
    expect(queue.published).toHaveLength(0);
  });

  it("does not publish when validation fails", async () => {
    const queue = createMemoryQueue();
    const process = distributedProcess<void, void, { email: string }>({
      name: "invalid.distributed",
      auth: () => ok(),
      validate() {
        return validationFail("Invalid.");
      },
      handle() {
        return ok();
      },
      map() {
        return { email: "ada@example.com" };
      },
      work() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.dispatch("invalid.distributed");

    expect(result.meta.kind).toBe("validation");
    expect(queue.published).toHaveLength(0);
  });

  it("does not publish when handle returns a fault", async () => {
    const queue = createMemoryQueue();
    const process = distributedProcess<void, unknown, Record<string, never>>({
      name: "faulted.distributed",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return fail("Foreground failed.");
      },
      map() {
        return {};
      },
      work() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.dispatch("faulted.distributed");

    expect(result.meta.kind).toBe("business");
    expect(queue.published).toHaveLength(0);
  });

  it("returns a system fault when map throws", async () => {
    const queue = createMemoryQueue();
    const error = new Error("Cannot map payload.");
    const process = distributedProcess<void, void, Record<string, never>>({
      name: "map.explodes",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        throw error;
      },
      work() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.dispatch("map.explodes");

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Cannot map payload.", details: error }],
      meta: {
        kind: "system",
        process: "map.explodes"
      }
    });
    expect(queue.published).toHaveLength(0);
  });

  it("returns a system fault when queue publish fails", async () => {
    const error = new Error("Queue unavailable.");
    const queue = createMemoryQueue({ publishError: error });
    const process = distributedProcess({
      name: "publish.explodes",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return { id: "payload_1" };
      },
      work() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.dispatch("publish.explodes");

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Queue unavailable.", details: error }],
      meta: {
        kind: "system",
        process: "publish.explodes"
      }
    });
  });

  it("worker host subscribes distributed processes and starts the queue", async () => {
    const queue = createMemoryQueue();
    const distributed = distributedProcess({
      name: "email.sendWelcome",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work() {
        return ok();
      }
    });
    const business = businessProcess({
      name: "users.create",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [distributed, business],
      services: {},
      adapters: { queue }
    });

    await createWorkerHost(app).start();

    expect(queue.subscriptions.map((subscription) => subscription.topic)).toEqual(["email.sendWelcome"]);
    expect(queue.started).toBe(true);
  });

  it("worker host stops the queue adapter", async () => {
    const queue = createMemoryQueue();
    const distributed = distributedProcess({
      name: "email.sendWelcome",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [distributed],
      services: {},
      adapters: { queue }
    });
    const host = createWorkerHost(app);

    await host.start();
    await host.stop();

    expect(queue.started).toBe(true);
    expect(queue.stopped).toBe(true);
  });

  it("worker message execution calls work directly with worker metadata", async () => {
    const queue = createMemoryQueue();
    const work = vi.fn((ctx, payload: { email: string }) => {
      expect(ctx.metadata.runtime).toBe("worker");
      expect(ctx.metadata.correlationId).toBe("corr_123");
      expect(ctx.metadata.callerProcessName).toBe("users.register");
      expect(ctx.metadata.executionStack).toEqual(["users.register", "email.sendWelcome"]);
      return value({ sentTo: payload.email });
    });
    const process = distributedProcess<void, void, { email: string }>({
      name: "email.sendWelcome",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return { email: "ada@example.com" };
      },
      work
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.runWorkerMessage({
      process: "email.sendWelcome",
      payload: { email: "ada@example.com" },
      metadata: {
        correlationId: "corr_123",
        caller: "users.register",
        createdAt: "2026-04-30T00:00:00.000Z",
        executionStack: ["users.register", "email.sendWelcome"]
      }
    });

    expect(work).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      ok: true,
      data: { sentTo: "ada@example.com" },
      meta: {
        process: "email.sendWelcome",
        correlationId: "corr_123"
      }
    });
  });

  it("returns a system fault for malformed worker messages", async () => {
    const queue = createMemoryQueue();
    const work = vi.fn(() => ok());
    const process = distributedProcess({
      name: "email.sendWelcome",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    const result = await app.runWorkerMessage({
      process: "email.sendWelcome",
      payload: { email: "ada@example.com" }
    } as any);

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: 'Worker message for "email.sendWelcome" is missing metadata.' }],
      meta: { kind: "system" }
    });
    expect(work).not.toHaveBeenCalled();
  });

  it("worker host rejects messages delivered to the wrong process subscription", async () => {
    const queue = createMemoryQueue();
    const firstWork = vi.fn(() => ok());
    const secondWork = vi.fn(() => ok());
    const first = distributedProcess({
      name: "email.sendWelcome",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work: firstWork
    });
    const second = distributedProcess({
      name: "email.sendReceipt",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work: secondWork
    });
    const app = createNextSignalApp({
      processes: [first, second],
      services: {},
      adapters: { queue }
    });

    await createWorkerHost(app).start();

    await expect(
      queue.subscriptions[0]!.handler({
        process: "email.sendReceipt",
        payload: { email: "ada@example.com" },
        metadata: {
          correlationId: "corr_123",
          createdAt: "2026-04-30T00:00:00.000Z"
        }
      })
    ).rejects.toThrow('Queue subscription for "email.sendWelcome" received a message for "email.sendReceipt".');
    expect(firstWork).not.toHaveBeenCalled();
    expect(secondWork).not.toHaveBeenCalled();
  });

  it("validates transient payloads before worker execution", async () => {
    const queue = createMemoryQueue();
    const work = vi.fn(() => ok());
    const process = distributedProcess({
      name: "email.sendWelcome",
      transient: (input: unknown) =>
        typeof input === "object" && input !== null && "email" in input,
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        queue,
        validation: createSchemaValidationAdapter()
      }
    });

    const result = await app.runWorkerMessage({
      process: "email.sendWelcome",
      payload: { name: "Ada" },
      metadata: {
        correlationId: "corr_123",
        createdAt: "2026-04-30T00:00:00.000Z"
      }
    });

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Validation failed." }],
      meta: {
        kind: "validation",
        process: "email.sendWelcome"
      }
    });
    expect(work).not.toHaveBeenCalled();
  });

  it("worker host throws system faults so queue adapters can retry", async () => {
    const queue = createMemoryQueue();
    const error = new Error("Email service unavailable.");
    const process = distributedProcess({
      name: "email.sendWelcome",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work() {
        throw error;
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue }
    });

    await createWorkerHost(app).start();
    await expect(
      queue.subscriptions[0]!.handler({
        process: "email.sendWelcome",
        payload: { email: "ada@example.com" },
        metadata: {
          correlationId: "corr_123",
          createdAt: "2026-04-30T00:00:00.000Z"
        }
      })
    ).rejects.toThrow(error);
  });

  it("worker host logs expected worker faults without throwing", async () => {
    const queue = createMemoryQueue();
    const logger = createMemoryLogger();
    const process = distributedProcess({
      name: "email.sendWelcome",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      },
      map() {
        return {};
      },
      work() {
        return fail("Email suppressed.");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { queue, logger }
    });

    await createWorkerHost(app).start();
    await expect(
      queue.subscriptions[0]!.handler({
        process: "email.sendWelcome",
        payload: { email: "ada@example.com" },
        metadata: {
          correlationId: "corr_123",
          createdAt: "2026-04-30T00:00:00.000Z"
        }
      })
    ).resolves.toBeUndefined();

    expect(logger.entries.warn).toHaveLength(1);
    expect(logger.entries.warn[0]).toMatchObject({
      message: "Worker process returned a fault result.",
      process: "email.sendWelcome",
      correlationId: "corr_123"
    });
  });
});

function createMemoryQueue(options: { publishError?: Error } = {}): QueueAdapter & {
  published: QueueMessage[];
  subscriptions: QueueSubscription[];
  started: boolean;
  stopped: boolean;
} {
  return {
    published: [],
    subscriptions: [],
    started: false,
    stopped: false,
    async publish(message) {
      if (options.publishError) throw options.publishError;
      this.published.push(message);
    },
    subscribe(subscription) {
      this.subscriptions.push(subscription);
    },
    async start() {
      this.started = true;
    },
    async stop() {
      this.stopped = true;
    }
  };
}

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
