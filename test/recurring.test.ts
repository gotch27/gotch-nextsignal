import { describe, expect, it, vi } from "vitest";
import {
  businessProcess,
  createNextSignalApp,
  fail,
  interval,
  ok,
  recurringProcess,
  value,
  type LoggerAdapter,
  type QueueAdapter,
  type QueueMessage,
  type QueueSubscription,
  type SchedulerAdapter,
  type ScheduleSubscription
} from "../src";
import { createBackgroundHost, createSchedulerHost } from "../src/worker";

describe("recurring workflow", () => {
  it("requires a scheduler adapter when recurring processes are registered", () => {
    const process = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle() {
        return ok();
      }
    });

    expect(() =>
      createNextSignalApp({
        processes: [process],
        services: {}
      })
    ).toThrow('Recurring process "maintenance.pruneLogs" requires a scheduler adapter.');
  });

  it("rejects invalid interval schedules at app creation", () => {
    const process = recurringProcess({
      name: "maintenance.invalid",
      schedule: interval({ everyMs: 0 }),
      handle() {
        return ok();
      }
    });

    expect(() =>
      createNextSignalApp({
        processes: [process],
        services: {},
        adapters: { scheduler: createMemoryScheduler() }
      })
    ).toThrow('Recurring process "maintenance.invalid" interval must be greater than zero.');
  });

  it("runs recurring processes with scheduler metadata and no auth or validate hooks", async () => {
    const scheduler = createMemoryScheduler();
    const process = recurringProcess<{ pruned: number }>({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle(ctx) {
        expect(ctx.metadata.runtime).toBe("scheduler");
        expect(ctx.metadata.processKind).toBe("recurring");
        expect(ctx.schedule).toMatchObject({
          scheduledAt: "2026-04-30T00:00:00.000Z",
          trigger: "interval",
          schedule: { type: "interval", everyMs: 60_000 }
        });
        return value({ pruned: 5 });
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { scheduler }
    });

    const result = await app.runScheduledProcess("maintenance.pruneLogs", {
      scheduledAt: "2026-04-30T00:00:00.000Z",
      trigger: "interval"
    });

    expect(result).toMatchObject({
      ok: true,
      data: { pruned: 5 },
      meta: {
        process: "maintenance.pruneLogs"
      }
    });
    expect(result.meta.correlationId).toEqual(expect.any(String));
  });

  it("blocks direct dispatch of recurring processes", async () => {
    const scheduler = createMemoryScheduler();
    const handle = vi.fn(() => ok());
    const process = recurringProcess({
      name: "maintenance.directDispatch",
      schedule: interval({ everyMs: 60_000 }),
      handle
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { scheduler }
    });

    const result = await app.dispatch("maintenance.directDispatch");

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Recurring process cannot be dispatched directly: maintenance.directDispatch. Use runScheduledProcess instead." }],
      meta: { kind: "system" }
    });
    expect(handle).not.toHaveBeenCalled();
  });

  it("skips recurring handle when shouldRun returns false", async () => {
    const scheduler = createMemoryScheduler();
    const handle = vi.fn(() => ok());
    const process = recurringProcess({
      name: "maintenance.disabled",
      schedule: interval({ everyMs: 60_000 }),
      shouldRun() {
        return false;
      },
      handle
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: { scheduler }
    });

    const result = await app.runScheduledProcess("maintenance.disabled");

    expect(result.ok).toBe(true);
    expect(handle).not.toHaveBeenCalled();
  });

  it("recurring processes can chain business processes through the mediator", async () => {
    const scheduler = createMemoryScheduler();
    const business = businessProcess({
      name: "maintenance.pruneLogsBusiness",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx) {
        expect(ctx.metadata.callerProcessName).toBe("maintenance.pruneLogs");
        expect(ctx.metadata.executionStack).toEqual([
          "maintenance.pruneLogs",
          "maintenance.pruneLogsBusiness"
        ]);
        expect(ctx.schedule?.trigger).toBe("interval");
        return value({ deleted: 3 });
      }
    });
    const recurring = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle(ctx) {
        return ctx.mediator.dispatch("maintenance.pruneLogsBusiness");
      }
    });
    const app = createNextSignalApp({
      processes: [recurring, business],
      services: {},
      adapters: { scheduler }
    });

    const result = await app.runScheduledProcess("maintenance.pruneLogs");

    expect(result).toMatchObject({
      ok: true,
      data: { deleted: 3 },
      meta: {
        process: "maintenance.pruneLogs"
      }
    });
  });

  it("scheduler host subscribes recurring processes and starts the scheduler", async () => {
    const scheduler = createMemoryScheduler();
    const recurring = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000, runOnStart: true }),
      overlap: "skip",
      handle() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [recurring],
      services: {},
      adapters: { scheduler }
    });

    await createSchedulerHost(app).start();

    expect(scheduler.subscriptions).toHaveLength(1);
    expect(scheduler.subscriptions[0]).toMatchObject({
      process: "maintenance.pruneLogs",
      schedule: { type: "interval", everyMs: 60_000, runOnStart: true },
      overlap: "skip"
    });
    expect(scheduler.started).toBe(true);
  });

  it("scheduler host stops the scheduler adapter", async () => {
    const scheduler = createMemoryScheduler();
    const recurring = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [recurring],
      services: {},
      adapters: { scheduler }
    });
    const host = createSchedulerHost(app);

    await host.start();
    await host.stop();

    expect(scheduler.started).toBe(true);
    expect(scheduler.stopped).toBe(true);
  });

  it("scheduler host throws system faults so scheduler adapters can react", async () => {
    const scheduler = createMemoryScheduler();
    const error = new Error("Maintenance failed.");
    const recurring = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle() {
        throw error;
      }
    });
    const app = createNextSignalApp({
      processes: [recurring],
      services: {},
      adapters: { scheduler }
    });

    await createSchedulerHost(app).start();

    await expect(scheduler.subscriptions[0]!.handler()).rejects.toThrow(error);
  });

  it("scheduler host logs expected recurring faults without throwing", async () => {
    const scheduler = createMemoryScheduler();
    const logger = createMemoryLogger();
    const recurring = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle() {
        return fail("Pruning suppressed.");
      }
    });
    const app = createNextSignalApp({
      processes: [recurring],
      services: {},
      adapters: { scheduler, logger }
    });

    await createSchedulerHost(app).start();
    await expect(scheduler.subscriptions[0]!.handler()).resolves.toBeUndefined();

    expect(logger.entries.warn).toHaveLength(1);
    expect(logger.entries.warn[0]).toMatchObject({
      message: "Recurring process returned a fault result.",
      process: "maintenance.pruneLogs"
    });
  });

  it("background host starts distributed workers and recurring scheduler", async () => {
    const queue = createMemoryQueue();
    const scheduler = createMemoryScheduler();
    const distributed = {
      name: "email.sendWelcome",
      kind: "distributed",
      auth: () => ok(),
      validate: () => ok(),
      handle: () => ok(),
      map: () => ({}),
      work: () => ok()
    } as const;
    const recurring = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [distributed, recurring],
      services: {},
      adapters: { queue, scheduler }
    });

    await createBackgroundHost(app).start();

    expect(queue.started).toBe(true);
    expect(queue.subscriptions.map((subscription) => subscription.topic)).toEqual(["email.sendWelcome"]);
    expect(scheduler.started).toBe(true);
    expect(scheduler.subscriptions.map((subscription) => subscription.process)).toEqual([
      "maintenance.pruneLogs"
    ]);
  });

  it("background host stops scheduler and queue adapters", async () => {
    const queue = createMemoryQueue();
    const scheduler = createMemoryScheduler();
    const distributed = {
      name: "email.sendWelcome",
      kind: "distributed",
      auth: () => ok(),
      validate: () => ok(),
      handle: () => ok(),
      map: () => ({}),
      work: () => ok()
    } as const;
    const recurring = recurringProcess({
      name: "maintenance.pruneLogs",
      schedule: interval({ everyMs: 60_000 }),
      handle() {
        return ok();
      }
    });
    const app = createNextSignalApp({
      processes: [distributed, recurring],
      services: {},
      adapters: { queue, scheduler }
    });
    const host = createBackgroundHost(app);

    await host.start();
    await host.stop();

    expect(queue.started).toBe(true);
    expect(queue.stopped).toBe(true);
    expect(scheduler.started).toBe(true);
    expect(scheduler.stopped).toBe(true);
  });
});

function createMemoryScheduler(): SchedulerAdapter & {
  subscriptions: ScheduleSubscription[];
  started: boolean;
  stopped: boolean;
} {
  return {
    subscriptions: [],
    started: false,
    stopped: false,
    schedule(subscription) {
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

function createMemoryQueue(): QueueAdapter & {
  subscriptions: QueueSubscription[];
  published: QueueMessage[];
  started: boolean;
  stopped: boolean;
} {
  return {
    subscriptions: [],
    published: [],
    started: false,
    stopped: false,
    async publish(message) {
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
