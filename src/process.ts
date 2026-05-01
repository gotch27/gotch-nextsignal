import { ok, type Result } from "./result.js";

export type MaybePromise<T> = T | Promise<T>;

export type ProcessKind = "api" | "business" | "distributed" | "recurring";

export type RuntimeKind = "api" | "foreground" | "worker" | "scheduler";

export type RequestContext = {
  method: string;
  url: string;
  headers: Record<string, string>;
};

export type LoggerAdapter = {
  debug?(entry: LogEntry): MaybePromise<void>;
  info(entry: LogEntry): MaybePromise<void>;
  warn(entry: LogEntry): MaybePromise<void>;
  error(entry: LogEntry): MaybePromise<void>;
};

export type LogEntry = {
  message: string;
  process?: string;
  correlationId?: string;
  data?: unknown;
  error?: unknown;
};

export type AuthAdapter<TUser = unknown> = {
  currentUser?(ctx: ProcessContext): MaybePromise<TUser | null>;
  requireUser?(ctx: ProcessContext): MaybePromise<Result<TUser>>;
  hasRole?(ctx: ProcessContext, role: string): MaybePromise<boolean>;
};

export type ValidationAdapter = {
  validate(schema: unknown, input: unknown): MaybePromise<Result>;
};

export type QueueMessage<TPayload = unknown> = {
  process: string;
  payload: TPayload;
  metadata: {
    correlationId: string;
    caller?: string;
    createdAt: string;
    executionStack?: string[];
  };
};

export type QueueSubscription = {
  topic: string;
  handler(message: QueueMessage): MaybePromise<void>;
};

export type QueueAdapter = {
  publish(message: QueueMessage): Promise<void>;
  subscribe(subscription: QueueSubscription): MaybePromise<void>;
  start?(): Promise<void>;
  stop?(): Promise<void>;
};

export type IntervalSchedule = {
  type: "interval";
  everyMs: number;
  runOnStart?: boolean;
};

export type ScheduleDefinition = IntervalSchedule;

export type RecurringOverlapPolicy = "allow" | "skip";

export type ScheduleContext = {
  scheduledAt: string;
  startedAt: string;
  trigger: string;
  schedule: ScheduleDefinition;
};

export type ScheduleTrigger = Partial<Omit<ScheduleContext, "schedule">>;

export type ScheduleSubscription = {
  process: string;
  schedule: ScheduleDefinition;
  overlap: RecurringOverlapPolicy;
  handler(trigger?: ScheduleTrigger): MaybePromise<void>;
};

export type SchedulerAdapter = {
  schedule(subscription: ScheduleSubscription): MaybePromise<void>;
  start?(): Promise<void>;
  stop?(): Promise<void>;
};

export type ProcessMetadata = {
  processName: string;
  processKind: ProcessKind;
  correlationId: string;
  callerProcessName?: string;
  executionStack: string[];
  runtime: RuntimeKind;
};

export type ProcessDefinitionMetadata = {
  description?: string;
  tags?: string[];
  owner?: string;
  version?: string;
};

export type ProcessContext<TServices = unknown> = {
  mediator: Mediator;
  logger: LoggerAdapter;
  config: import("./config.js").Config;
  services: TServices;
  auth: AuthAdapter;
  validate(schema: unknown, input: unknown): MaybePromise<Result>;
  request?: RequestContext;
  schedule?: ScheduleContext;
  metadata: ProcessMetadata;
};

export type ProcessLifecycle<TInput, TData, TServices = unknown> = {
  auth: (ctx: ProcessContext<TServices>, input: TInput) => MaybePromise<Result>;
  validate: (ctx: ProcessContext<TServices>, input: TInput) => MaybePromise<Result>;
  handle: (ctx: ProcessContext<TServices>, input: TInput) => MaybePromise<Result<TData>>;
};

export type ProcessDefinition<TInput = unknown, TData = unknown, TServices = unknown> =
  ProcessLifecycle<TInput, TData, TServices> & {
    name: string;
    kind: "api" | "business";
    input?: unknown;
    description?: string;
    metadata?: ProcessDefinitionMetadata;
  };

export type DistributedProcessDefinition<
  TInput = unknown,
  TData = unknown,
  TTransient = unknown,
  TServices = unknown
> = ProcessLifecycle<TInput, TData, TServices> & {
  name: string;
  kind: "distributed";
  input?: unknown;
  transient?: unknown;
  description?: string;
  metadata?: ProcessDefinitionMetadata;
  map: (ctx: ProcessContext<TServices>, input: TInput, result: Result<TData>) => MaybePromise<TTransient>;
  work: (ctx: ProcessContext<TServices>, transient: TTransient) => MaybePromise<Result>;
};

export type RecurringProcessDefinition<TData = unknown, TServices = unknown> = {
  name: string;
  kind: "recurring";
  schedule: ScheduleDefinition;
  overlap?: RecurringOverlapPolicy;
  description?: string;
  metadata?: ProcessDefinitionMetadata;
  shouldRun?: (ctx: ProcessContext<TServices>) => MaybePromise<boolean>;
  handle: (ctx: ProcessContext<TServices>) => MaybePromise<Result<TData>>;
};

export type AnyProcessDefinition =
  | ProcessDefinition<any, any, any>
  | DistributedProcessDefinition<any, any, any, any>
  | RecurringProcessDefinition<any, any>;

export type Mediator = {
  dispatch<TInput = unknown, TData = unknown>(processName: string, input?: TInput): Promise<Result<TData>>;
};

export function apiProcess<TInput = void, TData = void, TServices = unknown>(
  definition: Omit<ProcessDefinition<TInput, TData, TServices>, "kind">
): ProcessDefinition<TInput, TData, TServices> {
  return { ...definition, kind: "api" };
}

export function businessProcess<TInput = void, TData = void, TServices = unknown>(
  definition: Omit<ProcessDefinition<TInput, TData, TServices>, "kind">
): ProcessDefinition<TInput, TData, TServices> {
  return { ...definition, kind: "business" };
}

export function distributedProcess<
  TInput = void,
  TData = void,
  TTransient = void,
  TServices = unknown
>(
  definition: Omit<DistributedProcessDefinition<TInput, TData, TTransient, TServices>, "kind">
): DistributedProcessDefinition<TInput, TData, TTransient, TServices> {
  return { ...definition, kind: "distributed" };
}

export function recurringProcess<TData = void, TServices = unknown>(
  definition: Omit<RecurringProcessDefinition<TData, TServices>, "kind">
): RecurringProcessDefinition<TData, TServices> {
  return { ...definition, kind: "recurring" };
}

export function interval(options: { everyMs: number; runOnStart?: boolean }): IntervalSchedule {
  return {
    type: "interval",
    everyMs: options.everyMs,
    runOnStart: options.runOnStart
  };
}

export const defaultLogger: LoggerAdapter = {
  info(entry) {
    console.info(entry.message, entry);
  },
  warn(entry) {
    console.warn(entry.message, entry);
  },
  error(entry) {
    console.error(entry.message, entry);
  }
};

export const noopValidationAdapter: ValidationAdapter = {
  validate() {
    return ok();
  }
};

export const noopAuthAdapter: AuthAdapter = {};
