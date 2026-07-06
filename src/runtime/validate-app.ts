import type { NextSignalApp } from "../app.js";
import type { AnyProcessDefinition } from "../process.js";

export function validateApp(app: NextSignalApp<any>) {
  for (const process of app.processes.values()) {
    if (!process.name) throw new Error("Registered process is missing a name.");
    validateProcessLifecycle(process);

    if (process.kind === "distributed" && !app.adapters.queue) {
      throw new Error(`Distributed process "${process.name}" requires a queue adapter.`);
    }

    if (process.kind === "recurring" && !app.adapters.scheduler) {
      throw new Error(`Recurring process "${process.name}" requires a scheduler adapter.`);
    }
  }
}

function validateProcessLifecycle(process: AnyProcessDefinition) {
  if (!isKnownProcessKind(process.kind)) {
    throw new Error(`Process "${process.name}" has an unknown kind: ${String(process.kind)}.`);
  }

  if (process.kind === "recurring") {
    if (!process.schedule) throw new Error(`Recurring process "${process.name}" is missing a schedule.`);
    if (process.schedule.type === "interval" && process.schedule.everyMs <= 0) {
      throw new Error(`Recurring process "${process.name}" interval must be greater than zero.`);
    }
    if (typeof process.handle !== "function") {
      throw new Error(`Recurring process "${process.name}" is missing handle.`);
    }
    return;
  }

  if (typeof process.auth !== "function") {
    throw new Error(`Process "${process.name}" is missing auth.`);
  }
  if (typeof process.validate !== "function") {
    throw new Error(`Process "${process.name}" is missing validate.`);
  }
  if (typeof process.handle !== "function") {
    throw new Error(`Process "${process.name}" is missing handle.`);
  }

  if (process.kind === "distributed") {
    if (typeof process.map !== "function") {
      throw new Error(`Distributed process "${process.name}" is missing map.`);
    }
    if (typeof process.work !== "function") {
      throw new Error(`Distributed process "${process.name}" is missing work.`);
    }
  }
}

function isKnownProcessKind(kind: unknown) {
  return kind === "api" || kind === "business" || kind === "distributed" || kind === "recurring";
}
