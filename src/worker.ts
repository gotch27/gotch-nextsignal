import type { NextSignalApp } from "./app.js";
import type { QueueMessage, ScheduleTrigger } from "./process.js";

export function createBackgroundHost(app: NextSignalApp) {
  const workerHost = createWorkerHost(app);
  const schedulerHost = createSchedulerHost(app);

  return {
    async start() {
      await workerHost.start();
      await schedulerHost.start();
    },
    async stop() {
      await schedulerHost.stop();
      await workerHost.stop();
    }
  };
}

export function createWorkerHost(app: NextSignalApp) {
  return {
    async start() {
      await app.init();

      if (!app.adapters.queue) {
        if (hasDistributedProcesses(app)) {
          throw new Error("A queue adapter is required to start the NextSignal worker host.");
        }
        return;
      }

      for (const process of app.processes.values()) {
        if (process.kind !== "distributed") continue;

        await app.adapters.queue.subscribe({
          topic: process.name,
          handler: (message) => runWork(app, process.name, message)
        });
      }

      await app.adapters.queue.start?.();
    },
    async stop() {
      await app.adapters.queue?.stop?.();
    }
  };
}

export function createSchedulerHost(app: NextSignalApp) {
  return {
    async start() {
      await app.init();

      if (!app.adapters.scheduler) {
        if (hasRecurringProcesses(app)) {
          throw new Error("A scheduler adapter is required to start the NextSignal scheduler host.");
        }
        return;
      }

      for (const process of app.processes.values()) {
        if (process.kind !== "recurring") continue;

        await app.adapters.scheduler.schedule({
          process: process.name,
          schedule: process.schedule,
          overlap: process.overlap ?? "allow",
          handler: (trigger) => runScheduled(app, process.name, trigger)
        });
      }

      await app.adapters.scheduler.start?.();
    },
    async stop() {
      await app.adapters.scheduler?.stop?.();
    }
  };
}

async function runWork(
  app: NextSignalApp,
  expectedProcessName: string,
  message: QueueMessage
) {
  if (message.process !== expectedProcessName) {
    throw new Error(
      `Queue subscription for "${expectedProcessName}" received a message for "${message.process}".`
    );
  }

  const result = await app.runWorkerMessage(message);

  if (result.meta.kind === "system") {
    throw result.errors[0]?.details ?? new Error(result.errors[0]?.message ?? "Worker process failed.");
  }

  if (!result.ok) {
    await app.adapters.logger.warn({
      message: "Worker process returned a fault result.",
      process: message.process,
      correlationId: message.metadata.correlationId,
      data: result
    });
  }
}

async function runScheduled(
  app: NextSignalApp,
  processName: string,
  trigger?: ScheduleTrigger
) {
  const result = await app.runScheduledProcess(processName, trigger);

  if (result.meta.kind === "system") {
    throw result.errors[0]?.details ?? new Error(result.errors[0]?.message ?? "Recurring process failed.");
  }

  if (!result.ok) {
    await app.adapters.logger.warn({
      message: "Recurring process returned a fault result.",
      process: processName,
      correlationId: result.meta.correlationId,
      data: result
    });
  }
}

function hasDistributedProcesses(app: NextSignalApp) {
  return Array.from(app.processes.values()).some((process) => process.kind === "distributed");
}

function hasRecurringProcesses(app: NextSignalApp) {
  return Array.from(app.processes.values()).some((process) => process.kind === "recurring");
}
