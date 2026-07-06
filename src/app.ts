import { createConfig, type Config } from "./config.js";
import {
  defaultLogger,
  noopAuthAdapter,
  noopValidationAdapter,
  type AnyProcessDefinition,
  type AuthAdapter,
  type LoggerAdapter,
  type QueueAdapter,
  type QueueMessage,
  type RequestContext,
  type RuntimeKind,
  type SchedulerAdapter,
  type ScheduleContext,
  type ScheduleTrigger,
  type ValidationAdapter
} from "./process.js";
import { systemFail, type Result } from "./result.js";
import { createContext } from "./runtime/context.js";
import { executeProcess, executeRecurringProcess, executeWorkerProcess } from "./runtime/execute.js";
import { validateApp } from "./runtime/validate-app.js";

export type NextSignalAdapters = {
  logger?: LoggerAdapter;
  auth?: AuthAdapter;
  validation?: ValidationAdapter;
  queue?: QueueAdapter;
  scheduler?: SchedulerAdapter;
};

export type NextSignalApp<TServices = unknown> = {
  processes: Map<string, AnyProcessDefinition>;
  services: TServices;
  adapters: Required<Pick<NextSignalAdapters, "logger" | "auth" | "validation">> &
    Pick<NextSignalAdapters, "queue" | "scheduler">;
  config: Config;
  init(): Promise<void>;
  dispatch<TInput = unknown, TData = unknown>(
    processName: string,
    input?: TInput,
    options?: DispatchOptions
  ): Promise<Result<TData>>;
  runWorkerMessage(message: QueueMessage): Promise<Result>;
  runScheduledProcess(processName: string, trigger?: ScheduleTrigger): Promise<Result>;
};

export type CreateNextSignalAppOptions<TServices> = {
  processes: AnyProcessDefinition[];
  services: TServices;
  adapters?: NextSignalAdapters;
  config?: Config;
};

export type DispatchOptions = {
  correlationId?: string;
  callerProcessName?: string;
  executionStack?: string[];
  request?: RequestContext;
  runtime?: RuntimeKind;
  schedule?: ScheduleContext;
};

export function createNextSignalApp<TServices = unknown>(
  options: CreateNextSignalAppOptions<TServices>
): NextSignalApp<TServices> {
  const processes = new Map<string, AnyProcessDefinition>();

  for (const process of options.processes) {
    if (processes.has(process.name)) {
      throw new Error(`Duplicate process name registered: ${process.name}`);
    }
    processes.set(process.name, process);
  }

  const app: NextSignalApp<TServices> = {
    processes,
    services: options.services,
    adapters: {
      logger: options.adapters?.logger ?? defaultLogger,
      auth: options.adapters?.auth ?? noopAuthAdapter,
      validation: options.adapters?.validation ?? noopValidationAdapter,
      queue: options.adapters?.queue,
      scheduler: options.adapters?.scheduler
    },
    config: options.config ?? createConfig(),
    async init() {
      await app.config.load();
      validateApp(app);
    },
    async dispatch(processName, input, dispatchOptions = {}) {
      await app.init();
      const process = app.processes.get(processName);
      if (!process) return systemFail(new Error(`Process not registered: ${processName}`)) as Result<any>;
      if (process.kind === "recurring") {
        return systemFail(
          new Error(`Recurring process cannot be dispatched directly: ${processName}. Use runScheduledProcess instead.`)
        ) as Result<any>;
      }

      const correlationId = dispatchOptions.correlationId ?? crypto.randomUUID();
      const executionStack = [...(dispatchOptions.executionStack ?? []), process.name];
      const context = createContext(app, process, {
        ...dispatchOptions,
        correlationId,
        executionStack,
        runtime: dispatchOptions.runtime ?? "foreground"
      });

      return executeProcess(app, context, process, input);
    },
    async runWorkerMessage(message) {
      await app.init();

      const messageFault = validateWorkerMessage(message);
      if (messageFault) return messageFault;

      const process = app.processes.get(message.process);
      if (!process) return systemFail(new Error(`Process not registered: ${message.process}`));
      if (process.kind !== "distributed") {
        return systemFail(new Error(`Process is not distributed: ${message.process}`));
      }

      const context = createContext(app, process, {
        correlationId: message.metadata.correlationId,
        callerProcessName: message.metadata.caller,
        executionStack: message.metadata.executionStack ?? [process.name],
        runtime: "worker"
      });

      return executeWorkerProcess(context, process, message.payload);
    },
    async runScheduledProcess(processName, trigger = {}) {
      await app.init();

      const process = app.processes.get(processName);
      if (!process) return systemFail(new Error(`Process not registered: ${processName}`));
      if (process.kind !== "recurring") {
        return systemFail(new Error(`Process is not recurring: ${processName}`));
      }

      const now = new Date().toISOString();
      const context = createContext(app, process, {
        correlationId: crypto.randomUUID(),
        executionStack: [process.name],
        runtime: "scheduler",
        schedule: {
          scheduledAt: trigger.scheduledAt ?? now,
          startedAt: trigger.startedAt ?? new Date().toISOString(),
          trigger: trigger.trigger ?? process.schedule.type,
          schedule: process.schedule
        }
      });

      return executeRecurringProcess(context, process);
    }
  };

  validateApp(app);
  return app;
}

function validateWorkerMessage(message: QueueMessage): Result | undefined {
  if (!isObject(message)) return systemFail(new Error("Worker message must be an object."));
  if (typeof message.process !== "string" || message.process.length === 0) {
    return systemFail(new Error("Worker message is missing a process name."));
  }
  if (!isObject(message.metadata)) {
    return systemFail(new Error(`Worker message for "${message.process}" is missing metadata.`));
  }
  if (typeof message.metadata.correlationId !== "string" || message.metadata.correlationId.length === 0) {
    return systemFail(new Error(`Worker message for "${message.process}" is missing metadata.correlationId.`));
  }
  if (
    message.metadata.executionStack !== undefined &&
    (!Array.isArray(message.metadata.executionStack) ||
      message.metadata.executionStack.some((entry) => typeof entry !== "string"))
  ) {
    return systemFail(new Error(`Worker message for "${message.process}" has an invalid execution stack.`));
  }
}

function isObject(value: unknown): value is Record<PropertyKey, unknown> {
  return !!value && typeof value === "object";
}
