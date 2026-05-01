import type { NextSignalApp } from "../app.js";
import type { AnyProcessDefinition, ProcessContext } from "../process.js";
import { ok, systemFail, type Result } from "../result.js";

type DistributedProcess = Extract<AnyProcessDefinition, { kind: "distributed" }>;
type RecurringProcess = Extract<AnyProcessDefinition, { kind: "recurring" }>;

export async function executeProcess<TData>(
  app: NextSignalApp<any>,
  ctx: ProcessContext<any>,
  process: AnyProcessDefinition,
  input: unknown
): Promise<Result<TData>> {
  try {
    if (process.kind === "recurring") {
      return await executeRecurringProcess(ctx, process);
    }

    await ctx.logger.debug?.({
      message: "Process started.",
      process: process.name,
      correlationId: ctx.metadata.correlationId
    });

    const authResult = await process.auth(ctx, input);
    if (!authResult.ok) return withMetadata(authResult, ctx) as Result<TData>;

    const validationResult = await process.validate(ctx, input);
    if (!validationResult.ok) return withMetadata(validationResult, ctx) as Result<TData>;

    const result = await process.handle(ctx, input);

    if (result.ok && process.kind === "distributed") {
      const payload = await process.map(ctx, input, result);
      await app.adapters.queue?.publish({
        process: process.name,
        payload,
        metadata: {
          correlationId: ctx.metadata.correlationId,
          caller: ctx.metadata.callerProcessName,
          createdAt: new Date().toISOString(),
          executionStack: ctx.metadata.executionStack
        }
      });
    }

    await ctx.logger.debug?.({
      message: "Process completed.",
      process: process.name,
      correlationId: ctx.metadata.correlationId
    });

    return withMetadata(result, ctx) as Result<TData>;
  } catch (error) {
    await ctx.logger.error({
      message: "Process failed with system error.",
      process: process.name,
      correlationId: ctx.metadata.correlationId,
      error
    });
    return withMetadata(systemFail(error), ctx) as Result<TData>;
  }
}

export async function executeWorkerProcess(
  ctx: ProcessContext<any>,
  process: DistributedProcess,
  payload: unknown
): Promise<Result> {
  try {
    if (process.transient !== undefined) {
      const validationResult = await ctx.validate(process.transient, payload);
      if (!validationResult.ok) return withMetadata(validationResult, ctx);
    }

    const result = await process.work(ctx, payload);
    return withMetadata(result, ctx);
  } catch (error) {
    await ctx.logger.error({
      message: "Worker process failed with system error.",
      process: process.name,
      correlationId: ctx.metadata.correlationId,
      error
    });
    return withMetadata(systemFail(error), ctx);
  }
}

export async function executeRecurringProcess<TData>(
  ctx: ProcessContext<any>,
  process: RecurringProcess
): Promise<Result<TData>> {
  try {
    await ctx.logger.debug?.({
      message: "Recurring process started.",
      process: process.name,
      correlationId: ctx.metadata.correlationId,
      data: ctx.schedule
    });

    if (process.shouldRun && !(await process.shouldRun(ctx))) {
      await ctx.logger.debug?.({
        message: "Recurring process skipped.",
        process: process.name,
        correlationId: ctx.metadata.correlationId
      });
      return withMetadata(ok(), ctx) as Result<TData>;
    }

    const result = await process.handle(ctx);

    await ctx.logger.debug?.({
      message: "Recurring process completed.",
      process: process.name,
      correlationId: ctx.metadata.correlationId
    });

    return withMetadata(result, ctx) as Result<TData>;
  } catch (error) {
    await ctx.logger.error({
      message: "Recurring process failed with system error.",
      process: process.name,
      correlationId: ctx.metadata.correlationId,
      error
    });
    return withMetadata(systemFail(error), ctx) as Result<TData>;
  }
}

export function withMetadata<T>(result: Result<T>, ctx: ProcessContext<any>): Result<T> {
  return {
    ...result,
    meta: {
      ...result.meta,
      correlationId: ctx.metadata.correlationId,
      process: ctx.metadata.processName
    }
  };
}
